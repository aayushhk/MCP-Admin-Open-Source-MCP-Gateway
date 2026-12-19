import crypto from 'crypto';
import { db } from '../db/index.ts';
import { 
  approvalRules, 
  pendingTasks, 
  auditLogs, 
  vaultSecrets,
  telegramChatIds
} from '../db/schema.ts';
import { eq, and, inArray } from 'drizzle-orm';
import { matchRuleTarget, matchRuleCondition, type RuleTargetMatcher } from '../utils/approvalRulesHelper.ts';
import { decryptSecret } from './vaultHelper.ts';
import { resolveWorkspaceId } from '../utils/workspaceConfig.ts';

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export interface ApprovalGateOptions {
  userId?: string;
  target: RuleTargetMatcher;
  payload: any;
  callerName?: string;
  bypassRules?: boolean;
  onStatusUpdate?: (status: string) => void;
  triggerApprovalAutomations?: (userId: string, rule: any, taskId: string, toolName: string, args: any, ttl: number) => Promise<any>;
}

export interface ApprovalGateResult {
  allowed: boolean;
  blocked?: boolean;
  pending?: boolean;
  delegated?: boolean;
  taskId?: string;
  error?: string;
  status?: string;
  matchedRule?: any;
}

/**
 * Resolves all known canonical IDs and aliases for a user
 */
export async function resolveUserAliases(userId?: string): Promise<string[]> {
  const workspaceId = resolveWorkspaceId(process.env.WORKSPACE_ID);
  const aliases = new Set<string>([workspaceId]);
  if (userId && userId.trim()) {
    aliases.add(userId.trim());
    aliases.add(userId.trim().toLowerCase());
  }
  return Array.from(aliases);
}

/**
 * Universal Approval Enforcement Engine
 * Enforces zero-trust approval gates on Agents, MCP Servers, Tools, and Automations
 */
export async function evaluateApprovalGate(options: ApprovalGateOptions): Promise<ApprovalGateResult> {
  const { 
    userId, 
    target, 
    payload, 
    callerName, 
    bypassRules, 
    onStatusUpdate, 
    triggerApprovalAutomations 
  } = options;

  if (bypassRules || !userId || userId === 'guest') {
    return { allowed: true };
  }

  try {
    const userAliases = await resolveUserAliases(userId);
    const activeRules = await db.select().from(approvalRules).where(
      and(
        eq(approvalRules.isActive, true),
        inArray(approvalRules.userId, userAliases)
      )
    );

    if (!activeRules || activeRules.length === 0) {
      return { allowed: true };
    }

    const matchedRule = activeRules.find(r => {
      const isTargetMatch = matchRuleTarget(r.toolName, target);
      if (!isTargetMatch) return false;
      return matchRuleCondition(r.condition, payload || {});
    });

    if (!matchedRule) {
      return { allowed: true };
    }

    const targetDisplayName = 
      target.toolName || 
      target.agentName || 
      target.automationName || 
      target.serverName || 
      matchedRule.toolName || 
      'Protected Action';

    // 1. ACTION: BLOCK
    if (matchedRule.action === 'BLOCK') {
      const blockMsg = `Execution of "${targetDisplayName}" was blocked by security approval rule (${matchedRule.toolName}).`;
      if (onStatusUpdate) onStatusUpdate(`\n*System: Request blocked by security rule (${matchedRule.toolName}).*\n`);
      return {
        allowed: false,
        blocked: true,
        error: blockMsg,
        status: 'BLOCKED',
        matchedRule
      };
    }

    // 2. ACTION: AUTO_APPROVE
    if (matchedRule.action === 'AUTO_APPROVE') {
      try {
        await db.insert(auditLogs).values({
          id: 'log_' + crypto.randomBytes(4).toString('hex'),
          taskId: 'auto_' + crypto.randomBytes(4).toString('hex'),
          agentName: callerName || 'AI Agent / MCP Client',
          toolName: targetDisplayName,
          action: 'AUTO_APPROVED',
          actor: 'System (Approval Rule)',
          payload: payload || {},
          status: 'AUTO_APPROVED',
          userId: userId
        });
      } catch (_) {}
      return { allowed: true, matchedRule };
    }

    const taskId = 'task_' + crypto.randomBytes(4).toString('hex');
    const ttl = parseInt(payload?.__ttl || matchedRule.ttl || '30', 10);
    const responseMode = payload?.__responseMode || matchedRule.responseMode || 'ttd';
    const callerAgentName = callerName || 'AI Agent / MCP Client';

    // 3. ACTION: CONNECT_AUTOMATION
    if (matchedRule.action === 'CONNECT_AUTOMATION') {
      if (onStatusUpdate) onStatusUpdate(`\n*System: Request intercepted and delegated to connected automation(s).*`);
      if (typeof triggerApprovalAutomations === 'function' && userId) {
        triggerApprovalAutomations(userId, matchedRule, taskId, targetDisplayName, payload || {}, ttl).catch((e: any) =>
          console.error('[Approval Automation Trigger Error]:', e)
        );
      }
      return {
        allowed: false,
        delegated: true,
        error: `Request intercepted and delegated to connected automation. Standard execution bypassed.`,
        status: 'DELEGATED',
        taskId,
        matchedRule
      };
    }

    // 4. ACTION: REQUIRE_APPROVAL or TELEGRAM_APPROVAL
    await db.insert(pendingTasks).values({
      id: taskId,
      agentName: callerAgentName,
      toolName: targetDisplayName,
      payload: { ...(payload || {}), __ttl: ttl, __responseMode: responseMode },
      riskLevel: matchedRule.securityLevel || 'HIGH',
      status: 'PENDING_APPROVAL',
      userId: userId
    });

    // Telegram Interactive Notification Setup
    let tgMessageId: any = null;
    let tgChatId: any = null;
    let tgToken: any = null;
    let lastTgUpdate = ttl;

    try {
      tgToken = process.env.TELEGRAM_BOT_TOKEN;
      if (!tgToken && userId) {
        const allSecrets = await db.select().from(vaultSecrets).where(eq(vaultSecrets.userId, userId));
        const tgSecret = allSecrets.find(s => s.service.toLowerCase().includes('telegram'));
        if (tgSecret) {
          tgToken = decryptSecret(tgSecret.secretValue);
          if (tgSecret.service.startsWith('api_key:') || tgSecret.service.startsWith('header_auth:')) {
            try { tgToken = JSON.parse(tgToken).value || tgToken; } catch (_) {}
          }
        }
      }

      if (tgToken && matchedRule.telegramPhone) {
        const phone = String(matchedRule.telegramPhone).trim();
        if (isNaN(Number(phone)) || phone.includes('+')) {
          const searchUsername = phone.replace('@', '').toLowerCase();
          const stored = await db.select().from(telegramChatIds).where(eq(telegramChatIds.username, searchUsername)).limit(1);
          if (stored.length > 0) {
            tgChatId = stored[0].chatId;
          } else {
            const res = await fetch(`https://api.telegram.org/bot${tgToken}/getUpdates`);
            const data = await res.json();
            if (data.ok) {
              for (const update of [...data.result].reverse()) {
                if (update.message?.from?.username?.toLowerCase() === searchUsername) {
                  tgChatId = update.message.chat.id;
                  break;
                } else if (update.callback_query?.from?.username?.toLowerCase() === searchUsername) {
                  tgChatId = update.callback_query.message.chat.id;
                  break;
                }
              }
            }
          }
        } else {
          tgChatId = phone;
        }

        if (tgChatId) {
          const msgRes = await fetch(`https://api.telegram.org/bot${tgToken}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: tgChatId,
              text: `⚠️ <b>Approval Required</b>\n\n<b>Target:</b> ${targetDisplayName}\n<b>Payload:</b> <pre><code>${escapeHtml(JSON.stringify(payload || {}, null, 2).substring(0, 500))}</code></pre>\n<b>Time left:</b> ${ttl} seconds\n\nPlease approve or reject this execution.`,
              parse_mode: 'HTML',
              reply_markup: {
                inline_keyboard: [[
                  { text: '✅ Approve', callback_data: `approve_${taskId}` },
                  { text: '❌ Reject', callback_data: `reject_${taskId}` }
                ]]
              }
            })
          });
          const msgData = await msgRes.json();
          if (msgData.ok) tgMessageId = msgData.result.message_id;
        }
      }
    } catch (tgErr) {
      console.warn('[ApprovalGate] Telegram dispatch blip:', tgErr);
    }

    // Live approvals are handled directly in the dashboard and via optional Telegram notifications.

    if (matchedRule.action === 'TELEGRAM_APPROVAL' && !tgChatId) {
      await db.update(pendingTasks).set({ status: 'REJECTED' }).where(eq(pendingTasks.id, taskId)).catch(() => {});
      return {
        allowed: false,
        error: "Telegram Approval Failed: Could not resolve the Telegram username to a Chat ID. Please open a chat with your Telegram Bot and send a message so the agent can learn your Chat ID.",
        status: 'FAILED',
        taskId,
        matchedRule
      };
    }

    // Real-Time Time-To-Decide (TTD) Mode
    if (responseMode === 'ttd') {
      if (onStatusUpdate) {
        onStatusUpdate(`\n*System: Waiting up to ${ttl} seconds for human approval on "${targetDisplayName}"...*\n`);
      }

      let timeLeft = ttl;
      let finalStatus = 'PENDING_APPROVAL';

      while (timeLeft > 0) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        timeLeft--;

        if (tgChatId && tgMessageId && tgToken && (lastTgUpdate - timeLeft >= 5)) {
          lastTgUpdate = timeLeft;
          fetch(`https://api.telegram.org/bot${tgToken}/editMessageText`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: tgChatId,
              message_id: tgMessageId,
              text: `⚠️ <b>Approval Required</b>\n\n<b>Target:</b> ${targetDisplayName}\n<b>Payload:</b> <pre><code>${escapeHtml(JSON.stringify(payload || {}, null, 2).substring(0, 500))}</code></pre>\n<b>Time left:</b> ${timeLeft} seconds\n\nPlease approve or reject this execution.`,
              parse_mode: 'HTML',
              reply_markup: {
                inline_keyboard: [[
                  { text: '✅ Approve', callback_data: `approve_${taskId}` },
                  { text: '❌ Reject', callback_data: `reject_${taskId}` }
                ]]
              }
            })
          }).catch(() => {});
        }

        const currentTask = await db.select().from(pendingTasks).where(eq(pendingTasks.id, taskId)).limit(1);
        if (currentTask.length > 0 && currentTask[0].status !== 'PENDING_APPROVAL') {
          finalStatus = currentTask[0].status;
          break;
        }
      }

      if (finalStatus === 'APPROVED' || finalStatus === 'EXECUTED') {
        if (onStatusUpdate) onStatusUpdate(`\n*System: Request approved by human approver. Resuming execution...*\n`);
        return { allowed: true, taskId, matchedRule };
      } else if (finalStatus === 'REJECTED') {
        return {
          allowed: false,
          error: `Execution of "${targetDisplayName}" was rejected by human approver.`,
          status: 'REJECTED',
          taskId,
          matchedRule
        };
      } else {
        // Timed out
        await db.update(pendingTasks).set({ status: 'REJECTED' }).where(eq(pendingTasks.id, taskId)).catch(() => {});
        try {
          await db.insert(auditLogs).values({
            id: 'log_' + crypto.randomBytes(4).toString('hex'),
            taskId,
            agentName: callerAgentName,
            toolName: targetDisplayName,
            action: 'REJECTED',
            actor: 'System (Timeout)',
            payload: { ...(payload || {}), __ttl: ttl, __responseMode: responseMode },
            status: 'REJECTED',
            userId: userId
          });
        } catch (_) {}

        if (tgChatId && tgMessageId && tgToken) {
          fetch(`https://api.telegram.org/bot${tgToken}/editMessageText`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: tgChatId,
              message_id: tgMessageId,
              text: `⚠️ <b>Approval Required</b>\n\n<b>Target:</b> ${targetDisplayName}\n<b>Payload:</b> <pre><code>${escapeHtml(JSON.stringify(payload || {}, null, 2).substring(0, 500))}</code></pre>\n\n<b>Status:</b> ⏱️ TIMED OUT`,
              parse_mode: 'HTML'
            })
          }).catch(() => {});
        }

        return {
          allowed: false,
          error: `Execution of "${targetDisplayName}" timed out waiting for human approval (${ttl}s limit).`,
          status: 'TIMED_OUT',
          taskId,
          matchedRule
        };
      }
    } else {
      // responseMode === 'anytime'
      return {
        allowed: false,
        pending: true,
        error: `Execution of "${targetDisplayName}" paused: queued for human approval (Task ID: ${taskId}).`,
        status: 'PENDING_APPROVAL',
        taskId,
        matchedRule
      };
    }
  } catch (err: any) {
    console.error('[ApprovalGate] Unexpected error in evaluateApprovalGate:', err);
    return { allowed: true };
  }
}

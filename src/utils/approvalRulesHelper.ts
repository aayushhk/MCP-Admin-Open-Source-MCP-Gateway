export function normalizeName(name: string): string {
  return (name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export interface RuleTargetMatcher {
  toolName?: string;
  actionName?: string;
  serverId?: string;
  serverName?: string;
  agentId?: string;
  agentName?: string;
  automationId?: string;
  automationName?: string;
}

/**
 * Checks if an approval rule's configured target matches a called tool, MCP server, agent, or automation
 */
export function matchRuleTarget(ruleToolName: string, target: RuleTargetMatcher): boolean {
  if (!ruleToolName) return false;
  const cleanRule = ruleToolName.trim();
  const normRule = normalizeName(cleanRule);

  // Wildcard rules
  if (
    cleanRule === '*' || 
    normRule === 'all' || 
    normRule === 'alltools' || 
    normRule === 'all_tools' || 
    normRule === 'any' || 
    normRule === 'global' ||
    cleanRule.toLowerCase() === 'all tools' ||
    cleanRule.toLowerCase() === 'all_tools'
  ) {
    return true;
  }

  // 1. Tool name match
  if (target.toolName) {
    const normTool = normalizeName(target.toolName);
    if (normRule === normTool) return true;
    if (normTool.length >= 3 && normRule.length >= 3) {
      if (normTool.includes(normRule) || normRule.includes(normTool)) return true;
    }
  }

  // 2. Action name match (for piece/integration actions like slack__send_message or stripe.refund)
  if (target.actionName) {
    const normAction = normalizeName(target.actionName);
    if (normRule === normAction) return true;
  }

  // 3. MCP Server match (guards an entire MCP server)
  if (target.serverId) {
    if (cleanRule === target.serverId || cleanRule === `server:${target.serverId}` || cleanRule === `mcp_${target.serverId}` || cleanRule === `mcp_srv_${target.serverId}`) {
      return true;
    }
    if (normRule === normalizeName(target.serverId)) return true;
    if (cleanRule === 'all_mcp_servers' || normRule === 'mcpservers') return true;
  }
  if (target.serverName) {
    const normServer = normalizeName(target.serverName);
    if (normRule === normServer || normRule === normalizeName(`server_${target.serverName}`) || normRule === normalizeName(`mcp_${target.serverName}`)) {
      return true;
    }
  }

  // 4. AI Agent match (guards an agent invocation or chat)
  if (target.agentId) {
    if (cleanRule === target.agentId || cleanRule === `agent_${target.agentId}` || cleanRule === `agent:${target.agentId}`) {
      return true;
    }
    if (normRule === normalizeName(target.agentId)) return true;
    if (cleanRule === 'all_agents' || normRule === 'agents' || normRule === 'askagent') return true;
  }
  if (target.agentName) {
    const normAgent = normalizeName(target.agentName);
    if (
      normRule === normAgent ||
      normRule === normalizeName(`agent_${target.agentName}`) ||
      normRule === normalizeName(`ask_agent_${target.agentName}`) ||
      normRule === normalizeName(`ask_${target.agentName}`)
    ) {
      return true;
    }
  }

  // 5. Automation match (guards an automation execution or workflow run)
  if (target.automationId) {
    if (cleanRule === target.automationId || cleanRule === `auto_${target.automationId}` || cleanRule === `automation:${target.automationId}`) {
      return true;
    }
    if (normRule === normalizeName(target.automationId)) return true;
    if (cleanRule === 'all_automations' || normRule === 'automations' || normRule === 'runautomation') return true;
  }
  if (target.automationName) {
    const normAuto = normalizeName(target.automationName);
    if (
      normRule === normAuto ||
      normRule === normalizeName(`auto_${target.automationName}`) ||
      normRule === normalizeName(`run_automation_${target.automationName}`) ||
      normRule === normalizeName(`run_${target.automationName}`)
    ) {
      return true;
    }
  }

  return false;
}

export function matchRuleCondition(condition: string, args: any): boolean {
  if (!condition || condition === '*') return true;
  if (!args || typeof args !== 'object') return false;

  if (condition.trim().startsWith('{')) {
    try {
      const cond = JSON.parse(condition);
      const { key, dataType, operator, value, jsCode } = cond;
      
      let actualValue = args[key];
      if (actualValue === undefined) {
        const foundKey = Object.keys(args).find(k => k.toLowerCase() === key.toLowerCase());
        if (foundKey) {
          actualValue = args[foundKey];
        }
      }

      if (operator === 'js') {
        const codeToEval = jsCode || value;
        if (!codeToEval) return false;
        try {
          let fn;
          if (codeToEval.includes('=>') || codeToEval.trim().startsWith('function')) {
            fn = new Function(`return (${codeToEval})`)();
          } else {
            fn = new Function('value', 'args', `return (${codeToEval})`);
          }
          
          if (typeof fn === 'function') {
            return !!fn(actualValue, args);
          } else {
            return !!fn;
          }
        } catch (jsErr) {
          console.error('Error evaluating custom JS rule:', jsErr);
          return false;
        }
      }

      if (actualValue === undefined) {
        if (operator === 'is_empty') return true;
        if (operator === 'is_not_empty') return false;
        return false;
      }

      if (dataType === 'string') {
        const actualStr = String(actualValue);
        const compStr = String(value || '');
        
        switch (operator) {
          case '==':
          case 'equals':
            return actualStr === compStr;
          case '!=':
          case 'not_equals':
            return actualStr !== compStr;
          case 'starts_with':
            return actualStr.startsWith(compStr);
          case 'ends_with':
            return actualStr.endsWith(compStr);
          case 'contains':
            return actualStr.includes(compStr);
          case 'matches':
            try {
              const regex = new RegExp(compStr);
              return regex.test(actualStr);
            } catch (e) {
              return false;
            }
          case 'is_empty':
            return actualStr.trim() === '';
          case 'is_not_empty':
            return actualStr.trim() !== '';
          case 'length_eq':
            return actualStr.length === Number(compStr);
          case 'length_gt':
            return actualStr.length > Number(compStr);
          case 'length_lt':
            return actualStr.length < Number(compStr);
          default:
            return false;
        }
      } else if (dataType === 'int' || dataType === 'number') {
        const actualNum = Number(actualValue);
        const compNum = Number(value);
        if (isNaN(actualNum)) return false;

        switch (operator) {
          case '==':
          case 'equals':
            return actualNum === compNum;
          case '!=':
          case 'not_equals':
            return actualNum !== compNum;
          case '>':
          case 'greater_than':
            return actualNum > compNum;
          case '<':
          case 'less_than':
            return actualNum < compNum;
          case '>=':
          case 'greater_than_or_equal':
            return actualNum >= compNum;
          case '<=':
          case 'less_than_or_equal':
            return actualNum <= compNum;
          default:
            return false;
        }
      } else if (dataType === 'boolean') {
        const actualBool = actualValue === true || String(actualValue).toLowerCase() === 'true';
        switch (operator) {
          case '==':
          case 'equals':
          case 'eq_true':
            return actualBool === true;
          case 'eq_false':
            return actualBool === false;
          default:
            return false;
        }
      }
    } catch (parseErr) {
      console.error('Failed to parse advanced rule condition JSON:', parseErr);
    }
  }

  const operators = ['>=', '<=', '==', '!=', '=', '>', '<'];
  let operator = '';
  let parts: string[] = [];

  for (const op of operators) {
    if (condition.includes(op)) {
      operator = op;
      parts = condition.split(op);
      break;
    }
  }

  if (!operator || parts.length < 2) {
    const key = condition.trim();
    return args[key] !== undefined;
  }

  const key = parts[0].trim();
  const rawValue = parts[1].trim();

  let actualValue = args[key];
  if (actualValue === undefined) {
    const foundKey = Object.keys(args).find(k => k.toLowerCase() === key.toLowerCase());
    if (foundKey) {
      actualValue = args[foundKey];
    }
  }

  if (actualValue === undefined) return false;

  const actualStr = String(actualValue).trim();
  const compStr = rawValue.replace(/^['"]|['"]$/g, '').trim();

  const actualNum = Number(actualStr);
  const compNum = Number(compStr);
  const isNumeric = !isNaN(actualNum) && !isNaN(compNum);

  switch (operator) {
    case '==':
    case '=':
      return isNumeric ? actualNum === compNum : actualStr === compStr;
    case '!=':
      return isNumeric ? actualNum !== compNum : actualStr !== compStr;
    case '>':
      return isNumeric ? actualNum > compNum : actualStr > compStr;
    case '<':
      return isNumeric ? actualNum < compNum : actualStr < compStr;
    case '>=':
      return isNumeric ? actualNum >= compNum : actualStr >= compStr;
    case '<=':
      return isNumeric ? actualNum <= compNum : actualStr <= compStr;
    default:
      return false;
  }
}

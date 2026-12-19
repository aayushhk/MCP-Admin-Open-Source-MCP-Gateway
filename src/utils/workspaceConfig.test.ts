import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WORKSPACE_ID,
  resolveWorkspaceId,
  normalizeAiProvider,
  getDefaultModelForProvider,
  parseOAuthScopes,
  isAllowedOAuthRedirectUri,
} from './workspaceConfig';

test('resolveWorkspaceId falls back to local default and sanitizes input', () => {
  assert.equal(resolveWorkspaceId(undefined), DEFAULT_WORKSPACE_ID);
  assert.equal(resolveWorkspaceId('   '), DEFAULT_WORKSPACE_ID);
  assert.equal(resolveWorkspaceId('My-Workspace_1'), 'my-workspace_1');
  assert.equal(resolveWorkspaceId('owner@example.com'), 'owner@example.com');
  assert.equal(resolveWorkspaceId('!!!'), DEFAULT_WORKSPACE_ID);
});

test('normalizeAiProvider restricts providers to OpenAI and Anthropic without Gemini', () => {
  assert.equal(normalizeAiProvider('openai'), 'openai');
  assert.equal(normalizeAiProvider('anthropic'), 'anthropic');
  assert.equal(normalizeAiProvider('claude'), 'anthropic');
  assert.equal(normalizeAiProvider('gemini'), 'openai');
  assert.equal(normalizeAiProvider(undefined), 'openai');
});

test('getDefaultModelForProvider returns valid non-Gemini defaults', () => {
  assert.equal(getDefaultModelForProvider('openai'), 'gpt-4o-mini');
  assert.equal(getDefaultModelForProvider('anthropic'), 'claude-3-5-sonnet-20241022');
});

test('parseOAuthScopes parses and deduplicates whitespace scopes', () => {
  assert.deepEqual(parseOAuthScopes(''), ['mcp:tools']);
  assert.deepEqual(parseOAuthScopes('mcp:tools mcp:read mcp:tools'), ['mcp:tools', 'mcp:read']);
});

test('isAllowedOAuthRedirectUri allows https and localhost http only', () => {
  assert.equal(isAllowedOAuthRedirectUri('https://chatgpt.com/connector_platform_oauth_redirect'), true);
  assert.equal(isAllowedOAuthRedirectUri('http://localhost:3000/callback'), true);
  assert.equal(isAllowedOAuthRedirectUri('http://127.0.0.1:8080/cb'), true);
  assert.equal(isAllowedOAuthRedirectUri('http://evil.example.com/cb'), false);
  assert.equal(isAllowedOAuthRedirectUri('javascript:alert(1)'), false);
});

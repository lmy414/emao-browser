import { randomBytes } from 'node:crypto';

const SPEND = /(生成|立即生成|开始生成|创作|提交|generate|create|submit|确认消耗|立即购买|充值|支付)/i;
const TARGET_ERROR = /\b(?:TARGET_NOT_FOUND|TARGET_HIDDEN|AMBIGUOUS_TARGET|STALE_REF|STALE_TARGET|FRAME_NOT_FOUND|FRAME_ACCESS_DENIED|TARGET_NOT_FRAME|IDENTITY_MISMATCH)\b/;
const expiresInSeconds = 60;
const ttl = expiresInSeconds * 1000;

function targetKey(a) {
  const target = a.ref ? ['ref', a.ref] : a.selector ? ['selector', a.selector, a.index]
    : a.role ? ['role', a.role, a.name] : ['coordinates', a.x, a.y];
  return JSON.stringify([a.taskId || 'default', target, a.frameId ?? 0, a.frameRef, a.frame, a.revision, Boolean(a.double), a.button || 'left']);
}

function confirmationError(code, message) {
  const error = Error(`${code}：${message}`);
  error.code = code;
  return error;
}

const invalidId = () => confirmationError('INVALID_CONFIRM_ID', '确认码无效、已使用或与当前目标不匹配。请重新读取目标并请求确认。');

export function createSpendGuard() {
  const confirmations = new Map();
  function remove(id) {
    clearTimeout(confirmations.get(id)?.timer);
    confirmations.delete(id);
  }

  return {
    async check(browser, args, inspect) {
      const { confirmId, spend, costSummary, ...click } = args;
      const key = targetKey(click);
      let approved;
      if (confirmId !== undefined) {
        approved = confirmations.get(confirmId);
        if (!approved) throw invalidId();
        if (Date.now() >= approved.expiresAt) {
          remove(confirmId);
          throw confirmationError('CONFIRM_EXPIRED', '确认码已过期，请再次向用户请求确认。');
        }
        if (approved.browserId !== browser.id || approved.pageId !== click.pageId ||
            approved.sessionId !== click.sessionId || approved.targetKey !== key) throw invalidId();
        remove(confirmId);
      }

      let target;
      if (click.ref || click.selector || click.role) {
        try { target = await inspect({ ...click, action: 'inspect_target' }); }
        catch (error) {
          if (approved && TARGET_ERROR.test(error.message)) throw invalidId();
          if (!TARGET_ERROR.test(error.message)) throw error;
          if (spend !== true) return { click };
        }
      }
      const targetName = target?.name || click.name || click.ref || click.selector || click.role || '坐标点击';
      const pageUrl = target?.url || browser.state?.pages?.find(page => page.id === click.pageId)?.url || null;
      // The document-scoped ref identifies the element even if a late navigation
      // event updates the revision for a newly loaded page between calls.
      const inspectedKey = JSON.stringify([target?.ref, target?.frameId, targetName, pageUrl]);
      if (approved) {
        if (approved.inspectedKey !== inspectedKey) throw invalidId();
        if (Date.now() >= approved.expiresAt) throw confirmationError('CONFIRM_EXPIRED', '确认码已过期，请再次向用户请求确认。');
      } else if (spend === true || SPEND.test(target?.name || '')) {
        const id = `c_${randomBytes(16).toString('hex')}`;
        // Keep expired records briefly so callers can distinguish expiration from an unknown ID.
        const timer = setTimeout(() => remove(id), 2 * ttl);
        timer.unref();
        confirmations.set(id, { browserId: browser.id, pageId: click.pageId, sessionId: click.sessionId,
          targetKey: key, inspectedKey, targetName, costSummary: costSummary || null, expiresAt: Date.now() + ttl, timer });
        return { confirmation: { confirmationRequired: true, confirmId: id, expiresInSeconds,
          targetName, pageUrl, costSummary: costSummary || null,
          message: '请先向用户展示目标、页面和预计花费并征得明确同意。获得同意后，在 60 秒内用相同参数并带上 confirmId 再次调用 click。' } };
      }

      if (target?.ref) {
        click.ref = target.ref;
        if (target.frameId !== undefined) {
          click.frameId = target.frameId;
          delete click.frameRef;
          delete click.frame;
        }
      }
      return { click };
    },
    close() { for (const id of confirmations.keys()) remove(id); },
  };
}

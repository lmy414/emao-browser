// Batch execution for one browser serial queue.
//
// runBatch only sequences already-implemented single actions. The caller keeps
// browser selection, spend confirmation, uploads, screenshots and file handling
// in execute(step); this module never dispatches to a browser directly and never
// retries or replays a step that has already been sent.

export const MAX_BATCH_STEPS = 20;

export const BATCH_MANAGEMENT_ACTIONS = Object.freeze([
  'browsers', 'bind', 'unbind', 'status', 'open_browser', 'batch',
  'task_end', 'task_keep', 'task_pause', 'task_cleanup', 'setPaused', 'reload_extension',
]);

export const BATCH_STEP_ACTIONS = Object.freeze([
  'list_pages', 'tabs', 'new_page', 'open', 'navigate', 'focus', 'close_page', 'reload',
  'snapshot', 'find', 'screenshot', 'click', 'fill', 'type', 'insert_text', 'clear',
  'clipboard_read', 'clipboard_write', 'select', 'check', 'upload', 'hover', 'press',
  'scroll', 'wheel', 'drag', 'wait', 'evaluate', 'eval', 'handle_dialog', 'download', 'download_url',
]);

const STEP_ACTIONS = new Set(BATCH_STEP_ACTIONS);
const MANAGEMENT_ACTIONS = new Set(BATCH_MANAGEMENT_ACTIONS);
const OVERRIDE_KEYS = ['browserId', 'sessionId', 'clientName', 'taskId'];
// Inherit the last observed revision only for actions that resolve an element or
// a page target. Observations and navigations must always see the current page.
const REVISION_ACTIONS = new Set([
  'click', 'fill', 'type', 'insert_text', 'clear', 'select', 'check', 'upload',
  'hover', 'press', 'scroll', 'drag', 'screenshot', 'download',
]);
const NO_INHERITED_PAGE = new Set(['new_page', 'list_pages', 'tabs']);
const SETTLE_ACTIONS = new Set(['new_page', 'open', 'navigate', 'reload']);
const OBSERVATION_ACTIONS = new Set(['snapshot', 'find', 'wait', 'list_pages', 'tabs']);
const RECEIPT_FIELDS = [
  'pageId', 'revision', 'url', 'title', 'found', 'waited', 'navigated', 'reused', 'loaded',
  'closed', 'clicked', 'dispatched', 'uploaded', 'downloaded', 'file', 'savedAs', 'mimeType', 'width', 'height',
];
const SETTLE_TIMEOUT_MS = 500;

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function invalid(message) {
  const error = Error(message);
  error.code = 'INVALID_BATCH';
  return error;
}

function assertBatch(args) {
  if (!isObject(args)) throw invalid('批次参数必须是对象。');
  if (args.action !== 'batch') throw invalid('runBatch 只接受 action:"batch"。');
  if (args.browserId !== undefined) throw invalid('批次不接受 browserId；浏览器由 Broker 的单浏览器队列决定。');
  if (typeof args.sessionId !== 'string' || !args.sessionId.trim()) throw invalid('批次缺少有效的 sessionId。');
  if (args.clientName !== undefined && typeof args.clientName !== 'string') throw invalid('clientName 必须是字符串。');
  if (args.taskId !== undefined && (typeof args.taskId !== 'string' || !args.taskId.trim())) throw invalid('taskId 必须是非空字符串。');
  if (args.pageId !== undefined && (typeof args.pageId !== 'string' || !args.pageId.trim())) throw invalid('pageId 必须是非空字符串。');
  if (args.revision !== undefined && !Number.isFinite(args.revision)) throw invalid('revision 必须是数字。');

  const steps = args.steps;
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > MAX_BATCH_STEPS) {
    throw invalid(`批次需要 1 至 ${MAX_BATCH_STEPS} 个步骤。`);
  }
  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    if (!isObject(step)) throw invalid(`步骤 ${index} 必须是对象。`);
    const action = step.action;
    if (typeof action !== 'string' || !action) throw invalid(`步骤 ${index} 缺少 action。`);
    if (action === 'batch') throw invalid(`步骤 ${index} 不允许嵌套 batch。`);
    if (MANAGEMENT_ACTIONS.has(action)) throw invalid(`步骤 ${index} 不允许使用管理动作 ${action}。`);
    if (!STEP_ACTIONS.has(action)) throw invalid(`步骤 ${index} 的 action 无效：${action}。`);
    if (own(step, 'steps')) throw invalid(`步骤 ${index} 不允许包含 steps；禁止嵌套批次。`);
    for (const key of OVERRIDE_KEYS) {
      if (own(step, key)) throw invalid(`步骤 ${index} 不得覆盖 ${key}；sessionId/clientName/taskId 由批次继承，browserId 由 Broker 决定。`);
    }
    if (step.pageId !== undefined && (typeof step.pageId !== 'string' || !step.pageId.trim())) throw invalid(`步骤 ${index} 的 pageId 无效。`);
    if (step.revision !== undefined && !Number.isFinite(step.revision)) throw invalid(`步骤 ${index} 的 revision 无效。`);
    if (step.newTab !== undefined && typeof step.newTab !== 'boolean') throw invalid(`步骤 ${index} 的 newTab 必须是布尔值。`);
  }
  return steps;
}

function materialize(step, args, state) {
  const action = step.action;
  let pageId;
  if (typeof step.pageId === 'string') pageId = step.pageId;
  else if (!NO_INHERITED_PAGE.has(action)) pageId = state.currentPageId;

  let newTab = step.newTab;
  if (action === 'open') {
    // In a batch an omitted newTab reuses the current working page. Only an
    // explicit new_page or newTab:true creates another tab.
    if (newTab === true && typeof step.pageId !== 'string') pageId = undefined;
    else if (newTab === undefined && pageId) newTab = false;
    if (newTab === false && !pageId) pageId = state.currentPageId;
  }
  if (action === 'new_page' && typeof step.pageId !== 'string') pageId = undefined;

  const materialized = {
    ...step,
    sessionId: args.sessionId,
    clientName: args.clientName,
    taskId: args.taskId,
  };
  if (pageId) materialized.pageId = pageId;
  else delete materialized.pageId;
  if (action === 'open' && newTab !== undefined) materialized.newTab = newTab;

  let revision = step.revision;
  if (revision === undefined && pageId && REVISION_ACTIONS.has(action) && state.revisions.has(pageId)) {
    revision = state.revisions.get(pageId);
  }
  if (revision !== undefined) materialized.revision = revision;
  else delete materialized.revision;
  return materialized;
}

function navigatesCurrentPage(action, step) {
  return action === 'navigate' || action === 'reload' || (action === 'open' && step.newTab === false);
}

function trackResult(action, result, state) {
  if (action === 'close_page' && result?.closed) {
    if (typeof result.pageId === 'string') {
      state.revisions.delete(result.pageId);
      if (state.currentPageId === result.pageId) state.currentPageId = undefined;
    }
    return;
  }
  if (isObject(result) && typeof result.pageId === 'string' && action !== 'list_pages' && action !== 'tabs') {
    state.currentPageId = result.pageId;
  }
  if (!isObject(result)) return;
  const revision = result.revision ?? result.observation?.revision;
  const pageId = result.pageId ?? result.observation?.pageId ?? state.currentPageId;
  if (typeof revision === 'number' && Number.isFinite(revision) && pageId) state.revisions.set(pageId, revision);
}

function captureObservation(action, result, state) {
  if (!isObject(result)) return;
  if (isObject(result.observation)) state.lastObservation = result.observation;
  else if (OBSERVATION_ACTIONS.has(action)) state.lastObservation = result;
}

function compactReceipt(index, step, result) {
  const receipt = { index, action: step.action, ok: true };
  if (isObject(result)) {
    for (const key of RECEIPT_FIELDS) if (result[key] !== undefined) receipt[key] = result[key];
    if (isObject(result.observation)) receipt.observed = true;
  }
  return receipt;
}

function shouldSettle(step, result, nextStep) {
  if (!SETTLE_ACTIONS.has(step.action) || !nextStep || nextStep.action === 'wait') return false;
  if (!isObject(result) || result.closed || typeof result.pageId !== 'string') return false;
  // Managed adapters settle a new page and return its revision themselves.
  if (typeof result.revision === 'number') return false;
  // navigate/reload already return an observation on supported adapters. A newly
  // created tab can return before its document is ready, so give it one short
  // wait before the next step resolves an element.
  return result.loaded !== true && !isObject(result.observation);
}

function currentRevision(state) {
  return state.currentPageId && state.revisions.has(state.currentPageId) ? state.revisions.get(state.currentPageId) : null;
}

function baseResult(args, state, completed, status, total) {
  return {
    action: 'batch',
    status,
    taskId: args.taskId ?? null,
    sessionId: args.sessionId,
    clientName: args.clientName ?? null,
    pageId: state.currentPageId ?? null,
    revision: currentRevision(state),
    total,
    completed,
  };
}

function cancelledError(args, state, completed, total) {
  const error = Error('批次已取消；已完成的步骤不会重放，请核对页面后继续。');
  error.name = 'AbortError';
  error.code = 'BATCH_CANCELLED';
  error.completed = completed.map(receipt => ({ ...receipt }));
  error.partial = baseResult(args, state, error.completed, 'cancelled', total);
  return error;
}

export async function runBatch(args, execute, signal) {
  if (typeof execute !== 'function') throw invalid('runBatch 需要 execute(step) 函数。');
  const steps = assertBatch(args);
  const state = { currentPageId: args.pageId, revisions: new Map(), lastObservation: null };
  if (args.pageId && typeof args.revision === 'number') state.revisions.set(args.pageId, args.revision);
  const completed = [];
  let finalResult;

  if (signal?.aborted) throw cancelledError(args, state, completed, steps.length);

  for (let index = 0; index < steps.length; index += 1) {
    const rawStep = steps[index];
    const step = materialize(rawStep, args, state);
    if (signal?.aborted) throw cancelledError(args, state, completed, steps.length);

    // A navigation invalidates the old revision before the browser sees it.
    if (navigatesCurrentPage(rawStep.action, step) && typeof step.pageId === 'string') {
      state.revisions.delete(step.pageId);
    }

    let result;
    try {
      result = await execute(step, signal);
      if (result?.timeout === true || result?.ok === false || result?.loaded === false || result?.navigationError || result?.writeVerification?.matched === false) {
        throw Error(result.navigationError || result.error || (result.timeout ? 'WAIT_TIMEOUT：等待目标超时。' : '未能确认操作结果，请重新观察页面。'));
      }
    } catch (error) {
      if (signal?.aborted) throw cancelledError(args, state, completed, steps.length);
      const message = error?.message || String(error);
      const code = typeof error?.code === 'string'
        ? error.code : (message.match(/^([A-Z][A-Z0-9_]{2,})\s*[：:]/)?.[1] ?? null);
      return {
        ...baseResult(args, state, completed, 'stopped', steps.length),
        stopped: {
          index,
          action: rawStep.action,
          reason: 'step_failed',
          error: message,
          code,
          step,
        },
        observation: state.lastObservation,
        next: '批次已在失败步骤停止，后续步骤未执行。请先核对失败步骤和最后一次观察，再决定是否继续；禁止重放已经完成的步骤。',
      };
    }
    if (signal?.aborted) throw cancelledError(args, state, completed, steps.length);

    if (isObject(result) && result.confirmationRequired) {
      return {
        ...baseResult(args, state, completed, 'confirmation_required', steps.length),
        stopped: { index, action: rawStep.action, reason: 'confirmation_required' },
        pending: { index, action: rawStep.action, step, confirmation: result },
        confirmation: result,
        observation: state.lastObservation,
        next: '批次已在确认步骤停止，后续步骤未执行。向用户展示目标、页面和预计花费并取得明确同意后，用相同的 click 参数和 confirmId 单独重调 click；禁止重放已经完成的步骤。',
      };
    }

    trackResult(rawStep.action, result, state);
    captureObservation(rawStep.action, result, state);
    const receipt = compactReceipt(index, rawStep, result);
    completed.push(receipt);
    finalResult = result;

    if (shouldSettle(rawStep, result, steps[index + 1])) {
      const waitStep = {
        action: 'wait',
        pageId: result.pageId,
        timeout: SETTLE_TIMEOUT_MS,
        sessionId: args.sessionId,
        clientName: args.clientName,
        taskId: args.taskId,
      };
      try {
        const settled = await execute(waitStep, signal);
        if (settled?.timeout === true || settled?.ok === false) throw Error('等待页面就绪超时。');
        trackResult('wait', settled, state);
        receipt.settled = true;
      } catch (error) {
        if (signal?.aborted) throw cancelledError(args, state, completed, steps.length);
        receipt.settleError = error?.message || String(error);
        return { ...baseResult(args, state, completed, 'stopped', steps.length),
          stopped: { index, action: 'wait', reason: 'settle_failed', error: receipt.settleError },
          observation: state.lastObservation, next: '页面未就绪，请核对状态后继续。' };
      }
    }
  }

  return {
    ...baseResult(args, state, completed, 'completed', steps.length),
    result: finalResult ?? null,
    observation: state.lastObservation ?? finalResult ?? null,
    next: '批次已完成。收尾时用 task_end 关闭临时页，并用 keepPageIds 保留需要交付的结果页。',
  };
}

import { tr } from './i18n.js';
export function enabledAgents(agents, disabledIds) {
  const disabled = new Set(Array.isArray(disabledIds) ? disabledIds : []);
  return agents.filter(agent => !disabled.has(agent.id));
}

export async function warmupPreferences(storage) {
  const { emaoDefaultAgent, emaoDisabledAgents } = await storage.get(['emaoDefaultAgent', 'emaoDisabledAgents']);
  return { defaultAgent: emaoDefaultAgent, disabledAgents: emaoDisabledAgents };
}

// The sidebar and the settings page must resolve the same ACP option, including
// older agents that omit category and agents that group models by provider.
export function categoryOf(option) {
  if (option.category) return option.category;
  const id = String(option.id ?? '');
  if (/^(effort|reasoning[_-]?(effort|level)?|thought[_-]?level|variant)$/i.test(id)) return 'thought_level';
  if (/^model(Id)?$/i.test(id)) return 'model';
  if (/^(session[_-]?)?mode$/i.test(id)) return 'mode';
  return id;
}

export function choices(option) {
  if (!option) return [];
  if (option.type === 'boolean') return [{ value: true, name: tr('开启') }, { value: false, name: tr('关闭|toggle') }];
  if (!Array.isArray(option.options)) return [];
  const seen = new Set();
  return option.options.flatMap(group => Array.isArray(group?.options)
    ? group.options.map(o => ({ ...o, group: group.name })) : [group]).filter(item => {
    if (item?.value == null || item.value === '' || seen.has(item.value)) return false;
    seen.add(item.value);
    return true;
  });
}

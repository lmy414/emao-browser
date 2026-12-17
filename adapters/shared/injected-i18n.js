import messages from './injected-en.js';
import { translator } from './locale.js';

export const { tr, watchLanguage } = translator(messages);

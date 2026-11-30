import { byCode } from '../../../shared/languages.js';
import { sampleTranscript } from '../../../shared/smart.js';
// Offline provider for development and demos: returns the sample script with word timings.
export const mock = {
  name: 'mock',
  supports: () => true,
  async transcribe({ lang }) { return { ...sampleTranscript(lang || 'hinglish'), detected: !lang, provider: 'mock' }; },
  async translate({ lines, from, to }) {
    const src = byCode(from), dst = byCode(to);
    if (!dst) throw new Error('Unknown target language');
    return lines.map((line) => { const i = src?.sample.indexOf(line) ?? -1; return i >= 0 ? dst.sample[i] : line; });
  },
};

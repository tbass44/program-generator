export function normalizeProgramText(text: string): string {
  return text.replace(/\\r\\n|\\n|\\r|\r\n|\r/g, '\n');
}

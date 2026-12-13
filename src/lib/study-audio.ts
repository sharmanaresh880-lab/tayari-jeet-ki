export function appendDictation(note: string, transcript: string) {
  const text=transcript.trim();
  return text ? `${note}${note && !/\s$/.test(note) ? ' ' : ''}${text}`.slice(0,20000) : note;
}
export function spokenOption(transcript: string, options: readonly string[]) {
  const text=transcript.trim().toLocaleLowerCase();
  const index=options.findIndex(option=>option.toLocaleLowerCase()===text);
  if(index>=0)return index;
  const number=text.match(/^(?:option |answer )?([1-4abcd])\.?$/);
  const digit=number?.[1];
  if(digit)return /^[1-4]$/.test(digit)?Number(digit)-1:'abcd'.indexOf(digit);
  return -1;
}
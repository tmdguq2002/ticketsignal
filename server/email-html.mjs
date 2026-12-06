const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function emailHtml(message){
 const links=message.text.match(/https:\/\/[^\s]+/g)||[];
 const action=links.find(url=>/\/email\/(confirm|manage|unsubscribe)#token=/.test(url));
 const label=action?.includes('/confirm#')?'구독 확인 페이지 열기':action?.includes('/manage#')?'내 알림 관리하기':'구독 해지 페이지 열기';
 const body=message.text.split(/(https:\/\/[^\s]+)/g).map(part=>/^https:\/\//.test(part)?`<a href="${escape(part)}" style="color:#6044ce;word-break:break-all">${escape(part)}</a>`:escape(part).replace(/\n/g,'<br>')).join('');
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:24px;background:#f7f5fc;font-family:Arial,sans-serif;color:#252033"><main style="max-width:560px;margin:auto;padding:24px;background:white;border-radius:16px"><h2>${escape(message.subject)}</h2>${action?`<p><a href="${escape(action)}" style="display:inline-block;padding:16px 24px;background:#6044ce;color:white;text-decoration:none;border-radius:8px">${label}</a></p>`:''}<p style="line-height:1.8;overflow-wrap:anywhere">${body}</p></main></body></html>`;
}

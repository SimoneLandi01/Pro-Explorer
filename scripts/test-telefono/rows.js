const sc=[...document.querySelectorAll('body *')].find(e=>/Cancella recenti|risultat/.test(e.innerText||'')&&e.querySelector('input'))||document.body;
const rows=[...document.querySelectorAll('body *')].filter(e=>{const t=(e.innerText||''); return /\n/.test(t)&&/(km|m)\s*·|•/.test(t)&&e.children.length>=2&&t.length<160&&e.getBoundingClientRect().height>40&&e.getBoundingClientRect().height<140;});
const uniq=[]; for(const r of rows){ if(!uniq.some(u=>u.contains(r)||r.contains(u))) uniq.push(r);}
return uniq.slice(0,12).map(r=>r.innerText.replace(/\s*\n\s*/g,' | ')).join('\n');

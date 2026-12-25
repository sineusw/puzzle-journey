if(!window.__bjShowRewarded)return 'no hook, ads='+document.documentElement.dataset.ads;
// The app loads a video ahead of time; simulators are slow, so give that a minute before asking for it.
for(let i=0;i<120&&!st.includes('LOADED');i++)await new Promise(r=>setTimeout(r,500));
return (await window.__bjShowRewarded('coins'))===true?'ok':'not earned';

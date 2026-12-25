"""Simulator test only: adds a status line to the app's page and plays one test ad through the game's own code."""
import sys
page, run = sys.argv[1], open(sys.argv[2], encoding='utf-8').read()
js = """<script>(()=>{
const st=[];let el;
const say=t=>{st.push(t);console.log('ADS_SMOKE '+st.join(' | '))};
const draw=()=>{if(!el||!el.isConnected){el=document.createElement('p');el.style.cssText='position:fixed;left:0;right:0;bottom:0;z-index:2147483647;margin:0;padding:6px;background:#fff;color:#000;font:11px system-ui;pointer-events:none';(document.body||document.documentElement).appendChild(el)}el.textContent='SMOKE '+st.join(' | ')};
setInterval(draw,500);
const A=()=>window.Capacitor&&Capacitor.Plugins&&Capacitor.Plugins.AdMob;
const names={onRewardedVideoAdLoaded:'LOADED',onRewardedVideoAdFailedToLoad:'LOADFAIL',onRewardedVideoAdShowed:'SHOWED',onRewardedVideoAdFailedToShow:'SHOWFAIL',onRewardedVideoAdReward:'REWARD',onRewardedVideoAdDismissed:'CLOSED',interstitialAdLoaded:'LOADED',interstitialAdFailedToLoad:'LOADFAIL',interstitialAdShowed:'SHOWED',interstitialAdFailedToShow:'SHOWFAIL',interstitialAdDismissed:'CLOSED'};
setTimeout(async()=>{
 if(!A()){say('RESULT no AdMob plugin');return}
 for(const k in names)A().addListener(k,d=>say(names[k]+(d&&d.message?' '+d.message:'')));
 say('START');
 try{say('RESULT '+await (async()=>{%s})())}catch(e){say('RESULT error '+(e&&e.message||e))}
},12000);
})()</script>""" % run
s = open(page, encoding='utf-8').read()
i = s.rfind('</body>')
assert i > 0, 'no </body> in ' + page
open(page, 'w', encoding='utf-8').write(s[:i] + js + s[i:])
print('added the test ad script to', page)

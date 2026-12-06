# Creates this app's Game Center leaderboards in App Store Connect (idempotent; safe to re-run).
# Needs ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH, APP_ID and LEADERBOARDS (JSON list) in the environment.
import os, json, time, jwt, requests
KID=os.environ['ASC_KEY_ID'];ISS=os.environ['ASC_ISSUER_ID'];KEY=open(os.environ['ASC_KEY_PATH']).read();APP=os.environ['APP_ID']
LBS=json.loads(os.environ['LEADERBOARDS'])
def tok():return jwt.encode({'iss':ISS,'iat':int(time.time()),'exp':int(time.time())+1100,'aud':'appstoreconnect-v1'},KEY,algorithm='ES256',headers={'kid':KID})
def api(m,p,**k):
    r=requests.request(m,'https://api.appstoreconnect.apple.com'+p,headers={'Authorization':'Bearer '+tok()},**k)
    if r.status_code>=300:print(m,p,r.status_code,r.text[:400])
    return r
gd=api('GET',f'/v1/apps/{APP}/gameCenterDetail').json().get('data')
if not gd:
    r=api('POST','/v1/gameCenterDetails',json={'data':{'type':'gameCenterDetails','relationships':{'app':{'data':{'type':'apps','id':APP}}}}})
    gd=r.json().get('data');print('enabled Game Center:',r.status_code)
if not gd:raise SystemExit('Game Center could not be enabled for this app')
gcd=gd['id']
have={l['attributes'].get('vendorIdentifier'):l['id'] for l in api('GET',f'/v1/gameCenterDetails/{gcd}/gameCenterLeaderboards?limit=50').json().get('data',[])}
for lb in LBS:
    lid=have.get(lb['id'])
    if lid:print('exists',lb['id'])
    else:
        r=api('POST','/v1/gameCenterLeaderboards',json={'data':{'type':'gameCenterLeaderboards','attributes':{'referenceName':lb['name'],'vendorIdentifier':lb['id'],'defaultFormatter':'INTEGER','submissionType':'BEST_SCORE','scoreSortType':lb.get('sort','DESC')},'relationships':{'gameCenterDetail':{'data':{'type':'gameCenterDetails','id':gcd}}}}})
        print('created',lb['id'],r.status_code);lid=r.json()['data']['id'] if r.status_code<300 else None
    if lid and not api('GET',f'/v1/gameCenterLeaderboards/{lid}/localizations').json().get('data'):
        print('localized',lb['id'],api('POST','/v1/gameCenterLeaderboardLocalizations',json={'data':{'type':'gameCenterLeaderboardLocalizations','attributes':{'locale':'en-US','name':lb['name'],'formatterSuffix':lb.get('suffix',''),'formatterSuffixSingular':lb.get('suffix1',lb.get('suffix',''))},'relationships':{'gameCenterLeaderboard':{'data':{'type':'gameCenterLeaderboards','id':lid}}}}}).status_code)
print('DONE',[l['attributes'].get('vendorIdentifier') for l in api('GET',f'/v1/gameCenterDetails/{gcd}/gameCenterLeaderboards?limit=50').json().get('data',[])])

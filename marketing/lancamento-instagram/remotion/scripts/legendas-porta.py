"""Builds src/porta/legendas.json: what the owner says, word by word, in short pages.

Word starts come from Whisper (voz-porta.raw.json), snapped to the measured speech between pauses.
*Stars* mark the words set big. Run: python3 scripts/legendas-porta.py
"""
import pathlib
AQUI=pathlib.Path(__file__).resolve().parent
import json
W=[(t['text'].strip(),t['offsets']['from']/1000,t['offsets']['to']/1000) for t in json.load(open(AQUI/'voz-porta.raw.json'))['transcription'] if t['text'].strip()]
W[0:2]=[('Quantos',W[0][1],W[1][2])]
fix={'que?':'quê?'}
W=[(fix.get(a,a),b,c) for a,b,c in W]
# phrase end words -> measured speech span (pauses of the treated voice)
segs=[(10,.22,3.17),(12,3.69,6.70),(5,7.05,8.22),(13,8.70,12.70),(7,13.13,14.61),(2,14.91,15.45),(7,15.99,18.0),(2,18.26,18.74),(3,18.92,19.43),(11,19.83,22.59),(7,23.11,24.86),(7,25.21,27.57),(10,28.05,30.70),(3,31.05,31.90),(12,32.35,34.84),(4,35.11,35.85),(3,36.47,37.09)]
i=0;out=[]
for n,a,b in segs:
    w=W[i:i+n];i+=n;s,e=w[0][1],w[-1][2]
    # share by length, blended with Whisper's own times
    L=[len(x[0])+1.5 for x in w];T=sum(L);c=0
    for x,l in zip(w,L):
        f=(c/T)*.35+((x[1]-s)/(e-s))*.65;c+=l
        out.append([x[0],round(a+f*(b-a),3)])
    print(n,a,b,' '.join(x[0] for x in w))
assert i==len(W),(i,len(W))
pages="""Quantos clientes|*desistiram* de você|hoje sem nem você saber?
Eles procuraram|seu negócio,|não acharam|o *horário*|e nem o *endereço,*
e foram para|*outro lugar.*
Enquanto isso,|você passa o|*dia inteiro*|no WhatsApp|respondendo as|*mesmas perguntas.*
Que horas que abre?|Aonde que fica?|Quanto custa?
Um site|*responde tudo*|isso pra você,|de *dia*|e de *noite.*
E o cliente|chama você|no WhatsApp|com apenas|*um toque.*
Você não precisa|entender *nada*|de site.
Responde|*5 passos,*|escolhe entre|*3 direções.*
Você vê|seu *site pronto*|antes de *pagar.*|Se gostar,|é só *publicar.*
E aí, se alguém|procurar o|*seu negócio*|e ele estiver|*fechado,*|vai encontrar|*o quê?*
Link na bio."""
P=[p for l in pages.split('\n') for p in l.split('|')]
ends=[b for _,_,b in segs];k=0;res=[]
for p in P:
    ws=[];em=False
    for w in p.split():
        if w.startswith('*'):em=True
        c=w.replace('*','');assert c==out[k][0],(c,out[k]);ws.append({'t':c,'at':out[k][1],'big':em});k+=1
        if w.endswith('*'):em=False
    res.append({'w':ws})
assert k==len(out)
for a,b in zip(res,res[1:]+[None]):
    s=a['w'][-1]['at'];e=min([x for x in ends if x>s]);n=b['w'][0]['at'] if b else 99
    a['end']=round(n if n-e<.05 else min(n,e+.38),3)
json.dump(res,open(AQUI.parent/'src/porta/legendas.json','w'),ensure_ascii=False,indent=1)
for r in res:print(r['w'][0]['at'],r['end'],' '.join(x['t'] for x in r['w']))

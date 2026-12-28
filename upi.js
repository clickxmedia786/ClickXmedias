const singleRecipient=UPI_ID
const plans=[["Shopify Management + Order Verification",5000,"Shopify"],["A-to-Z E-Com Management",8000,"A-to-Z"],["AI Ads Video",1500,"AI Ads"],["Short / Reel Video Editing",2000,"Reels"],["Long Video Editing",5000,"Long Video"],["Video Shoot & Editing",25000,"Shoot"]]
async function setupUPI(account,session,success,receipt){
 const $=id=>document.getElementById(id), form=$('payment-form'),user=session.user
 const api=(name,data)=>account.api('/rest/v1/rpc/'+name,{method:'POST',body:JSON.stringify(data)})
 const panel=document.createElement('section')
 panel.id='upi'
 panel.innerHTML=`<h2>Pay via UPI</h2>
 <small>01 Pay　→　02 Submit UTR　→　03 Verification</small>
 <div class="paygrid"><div><label for="plan">Select your service</label><select id="plan"></select>
 <div class="coupon"><input id="code" maxlength="30" placeholder="Coupon code" aria-label="Coupon code"><button type="button" id="apply">Apply</button></div>
 <div id="offers"></div><div id="feedback" role="status"></div>
 <div id="bill"><s id="original"></s> <span id="saving"></span> <button type="button" id="clear">Remove</button></div>
 <small>Total payable</small><strong id="total"></strong>
 <div id="apps"><a>Pay via UPI / BHIM</a><a>Google Pay</a><a>PhonePe</a><a>Paytm</a></div>
 </div><div class="scan"><b>Scan to pay ClickXmedia</b><div id="qr"></div>
 <div>${singleRecipient}</div><button type="button" id="copy">Copy UPI ID</button>
 <p>Button kaam na kare to QR scan karo ya UPI ID copy karke apne UPI app mein paste karo.</p></div></div>
 <b>Direct UPI payment</b> · Payment seedha hamare bank account mein jata hai.
 <p>Check the recipient and amount before paying. We manually verify your UTR against our bank records.</p>`
 form.prepend(panel)

 const msg=document.createElement('div');msg.role='status';form.append(msg)
 const money=n=>'₹'+Number(n).toLocaleString('en-IN',{minimumFractionDigits:2})
 plans.forEach(([name,n],i)=>$('plan').add(new Option(name+' — '+money(n)+(i<2?'/month':''),i)))
 const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
 new IntersectionObserver(([e],o)=>{if(e.isIntersecting&&motion){panel.animate([{opacity:0,transform:'translateY(18px)'},{opacity:1,transform:'none'}],420);o.disconnect()}}).observe(panel)
 function report(el,t,bad=false){
 el.textContent=t;el.style.color=bad?'#b12032':'#087052'
 if(motion)el.animate(bad?[0,-6,6,-4,4,0].map(x=>({transform:'translateX('+x+'px)'})):[{opacity:.3},{opacity:1}],300)
 }
 let coupon='',total=0,version=0,busy=false
 const links=[...$('apps').children]
 function defaults(){ $('payment-email').value=user.email;$('payment-name').value=user.user_metadata?.full_name||'' }
 defaults()
 async function update(code='',burst=false){
 const id=++version,i=+$('plan').value,[name,base,note]=plans[i]
 coupon=code.trim().toUpperCase()
 $('service').value=name;$('payment-amount').value='';$('payment-submit').disabled=true
 links.forEach(a=>a.removeAttribute('href'));$('qr').replaceChildren();$('bill').hidden=true
 $('feedback').textContent='';$('total').textContent='…'
 let discount=0
 if(coupon)try{
 discount=Number(await api('upi_quote',{plan:i,promo:coupon}))
 if(id!==version)return
 if(!(discount>0&&discount<base))throw Error('Coupon unavailable')
 report($('feedback'),coupon+' applied')
 if(burst&&motion)for(let k=0;k<14;k++){
 let dot=document.createElement('i');$('feedback').append(dot)
 dot.style.background=['#ff922b','#134bfa','#10b981'][k%3]
 dot.animate([{transform:'translateY(0)'},{transform:'translate('+ (Math.random()*180-90)+'px,-52px) rotate(230deg)',opacity:0}],640).onfinish=()=>dot.remove()
 }
 }catch(e){if(id!==version)return;discount=0;coupon='';report($('feedback'),/coupon|minimum|video/i.test(e.message)?e.message:'Coupon unavailable. Check the code and try again.',true)}
 $('bill').hidden=!coupon;$('original').textContent=money(base);$('saving').textContent='Save '+money(discount)
 const start=total;total=+(base-discount).toFixed(2)
 const begin=performance.now()
 function tick(t){if(id!==version)return;let p=motion?Math.min(1,Math.max(0,(t-begin)/300)):1;$('total').textContent=money(start+(total-start)*p);if(p<1)requestAnimationFrame(tick)}
 tick(begin)
 $('payment-amount').value=total.toFixed(2)
 const args='?pa='+singleRecipient+'&pn=ClickXmedia&am='+total.toFixed(2)+'&cu=INR&tn='+encodeURIComponent(('ClickXmedia '+note+' '+coupon).trim())
 links.forEach((a,j)=>a.href=['upi://pay','tez://upi/pay','phonepe://pay','paytmmp://pay'][j]+args)
 const qr=qrcode(0,'M');qr.addData(links[0].getAttribute('href'));qr.make()
 $('qr').innerHTML=qr.createSvgTag(5,20)
 if(motion)$('qr').firstChild.animate([{opacity:0},{opacity:1}],280)
 $('payment-submit').disabled=busy
 }
 $('plan').onchange=()=>update(coupon)
 $('apply').onclick=()=> $('code').value.trim()?update($('code').value,true):report($('feedback'),'Enter a coupon code.',true)
 $('code').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('apply').click()}}
 $('clear').onclick=()=>{$('code').value='';update()}
 $('copy').onclick=async()=>{try{await navigator.clipboard.writeText(singleRecipient);report($('copy'),'✓ Copied');setTimeout(()=>$('copy').textContent='Copy UPI ID',1600)}catch{report($('feedback'),'Select and copy the UPI ID above.',true)}}
 panel.onclick=e=>{const a=e.target.closest('a,button');if(a&&motion)a.animate([{boxShadow:'0 0 0 0 #345aff55'},{boxShadow:'0 0 0 12px transparent'}],400)}
 panel.inert=true;$('payment-submit').disabled=true
 account.api('/rest/v1/coupons?select=code,type,value&active=eq.true').then(rows=>rows.forEach(c=>{
 const b=document.createElement('button');b.type='button';b.textContent=c.code+' · '+(c.type==='flat'?'₹'+c.value:c.value+'%')
 b.onclick=()=>{$('code').value=c.code;update(c.code,true)};$('offers').append(b)
 })).catch(()=>report($('feedback'),'Coupons unavailable. Check Supabase setup.',true))
 function status(t){$('latest').textContent=$('overview-status').textContent=t}
 status($('overview-status').textContent)
 async function refresh(){
 try{const [r]=await account.api('/rest/v1/upi_payments?select=*&customer_id=eq.'+user.id+'&order=created_at.desc&limit=1')
 if(r){receipt({...r,currency:'INR'});status({confirmed:'Verified',pending:'Verification pending',rejected:'Rejected'}[r.status])}}catch{report(msg,'Payment history unavailable. Check Supabase setup before paying.',true);if(!busy){links.forEach(a=>a.removeAttribute('href'));$('qr').textContent='Setup required';panel.inert=true;$('payment-submit').disabled=true}}
 }
 await refresh()
 if(!merchantReady){report(msg,"Merchant verification required before payment.",true);return}
 if(!msg.textContent){panel.inert=false;update()}
 window.addEventListener('focus',refresh)
 form.onsubmit=async e=>{
 e.preventDefault();if(busy||$('payment-submit').disabled)return
 busy=true;panel.inert=true;$('payment-submit').disabled=true
 try{
 const val=id=>$('payment-'+id).value.trim()
 const data={plan:+$('plan').value,promo:coupon,expected:total,customer:val('name'),mobile:val('phone'),utr:val('reference'),paid:val('date'),notes:val('notes'),proof:null}
 const f=$('proof').files[0]
 if(f){
 if(f.size>5242880||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('Choose a JPG, PNG or WebP up to 5 MB.')
 const bytes=new Uint8Array(await f.slice(0,12).arrayBuffer())
 const signature=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('')
 if(!({'image/png':/^89504e470d0a1a0a/,'image/jpeg':/^ffd8ff/,'image/webp':/^52494646........57454250/}[f.type].test(signature)))throw Error('Invalid screenshot format.')
 data.proof=user.id+'/'+crypto.randomUUID()+'.'+f.type.split('/')[1]
 await account.api('/storage/v1/object/payment-screenshots/'+data.proof,{method:'POST',headers:{'Content-Type':f.type},body:f})
 }
 await api('portal_submit',data)
 form.reset();defaults();await refresh();status('Payment submitted – verification pending');success('Payment submitted – verification pending')
 report(msg,'✓ Payment submitted – verification pending');update()
 }catch(e){report(msg,/duplicate|unique/i.test(e.message)?'This UTR has already been submitted. Check your payment history.':e.message,true)}
 finally{busy=false;panel.inert=false;$('payment-submit').disabled=false}
 }
}

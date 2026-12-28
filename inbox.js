async function enquiryAction(op,id){

 return window.ClickXmediaAccount.api('/rest/v1/rpc/'+op,{method:'POST',body:JSON.stringify(id?{entry:id}:{})})
}
async function updateCount(){
 const link=document.querySelector('a[href="checkout.html?inbox#review"]')
 if(!link||link.closest('[hidden]'))return
 const badge=link.querySelector('b')||document.createElement('b')
 link.append(badge)
 badge.style.cssText='background:#c81330;color:white;padding:1px 8px;border-radius:20px;font-weight:700'
 try{
 const count=Number(await enquiryAction('enquiry_count'))
 badge.textContent=count
 badge.hidden=count===0
 badge.setAttribute('aria-label',count+' unread enquiries')
 }catch{badge.hidden=true}
}
window.addEventListener('focus',updateCount)
setInterval(()=>{if(!document.hidden)updateCount()},5000)

async function loadInbox(){
 const screen=document.querySelector('#screen')
 screen.innerHTML='<h1>Contact enquiries</h1><section><div class="inbox-tools"><label>Search enquiries<input type="search" placeholder="Name, email, phone or service"></label><button id="onlyNew" aria-pressed="false">Unread only</button><button id="reloadInbox">Refresh</button></div><p id="matches" aria-live="polite"></p><div id="messages"></div></section>'
 const search=screen.querySelector('input')
 const messages=screen.querySelector('#messages')
 const filter=screen.querySelector("#onlyNew")
 let rows=[],unread=false
 filter.onclick=()=>{unread=!unread;filter.setAttribute("aria-pressed",String(unread));render()}
 function render(){
 const found=rows.filter(r=>(!unread||!r.read_at)&&JSON.stringify(r).toLowerCase().includes(search.value.trim().toLowerCase()))
 document.querySelector('#matches').textContent=found.length+' shown | '+rows.filter(r=>!r.read_at).length+' unread'
 messages.replaceChildren()
 if(!found.length)messages.textContent=search.value?"No matching enquiries. Try another search.":unread?"All caught up. No unread enquiries.":"No enquiries yet."
 for(const row of found){
 const card=document.createElement('article')
 const details=document.createElement('details')
 card.classList.toggle('fresh',!row.read_at)
 details.name='enquiries'
 const heading=document.createElement('summary')
 heading.className='contact-summary'
 for(const value of [row.name||'Customer',row.phone||'Phone unavailable','Open']){
   const span=document.createElement('span')
   span.textContent=value
   heading.append(span)
 }
 details.ontoggle=()=>heading.lastChild.textContent=details.open?'Close':'Open'
 details.append(heading)
 card.append(details)
 if(!row.read_at){
 const read=document.createElement('button')
 read.textContent='Mark as read'
 read.onclick=async()=>{
 try{await enquiryAction('enquiry_read',row.enquiry_key);row.read_at=true;read.remove();card.classList.remove("fresh");if(unread)render();else screen.querySelector("#matches").textContent=messages.children.length+" shown | "+rows.filter(r=>!r.read_at).length+" unread";await updateCount()}
 catch(e){document.querySelector('#error').textContent=e.message}
 }
 details.append(read)
 }
 for(const [field,label] of Object.entries({created_at:'Received',email:'Email',business_name:'Business',services:'Services',online_selling_status:'Store status',business_type:'Business type',store_url:'Store',message:'Message'})){
 if(!row[field])continue
 const p=document.createElement('p'),strong=document.createElement('strong')
 strong.textContent=label+' — '
 p.append(strong,field==='created_at'?new Date(row[field]).toLocaleString():[].concat(row[field]).join(', '))
 details.append(p)
 }
 messages.append(card)
 }
 }
 async function reload(){
 try{
{
 rows=await window.ClickXmediaAccount.api('/rest/v1/company_enquiries?select=*&order=created_at.desc')
 }
 render()
 }catch(e){messages.textContent=e.message}
 }
 search.oninput=render
 document.querySelector('#reloadInbox').onclick=reload
 await reload();await updateCount()
}

// Navbar interactivity: load the optional WebGL background only on request.
(function(){
  const navToggle = document.getElementById('navToggle');
  const mobileMenu = document.getElementById('mobileMenu');
  const nav3d = document.getElementById('nav3dToggle');
  if(navToggle && mobileMenu){
    navToggle.addEventListener('click', ()=>{
      const open = mobileMenu.classList.toggle('open');
      mobileMenu.setAttribute('aria-hidden', (!open).toString());
      navToggle.setAttribute('aria-expanded', open.toString());
    });
  }
  // 3D toggle — uses Site3D if available
  function update3dButton(enabled){
    if(!nav3d) return;
    nav3d.setAttribute('aria-pressed', enabled? 'true':'false');
  }
  if(nav3d){
    const saved = localStorage.getItem('site3d_enabled');
    const enabled = saved === '1';
    update3dButton(enabled);
    nav3d.title = enabled ? 'Disable optional 3D Background' : 'Enable optional 3D Background';
    let loading3d = false;
    function load3d(){
      if(window.Site3D){ window.Site3D.enable(); return; }
      if(loading3d) return;
      loading3d = true;
      const script = document.createElement('script');
      script.src = '/js/site-3d.js';
      script.async = true;
      script.onload = ()=>{ loading3d = false; if(window.Site3D && localStorage.getItem('site3d_enabled') === '1') window.Site3D.enable(); };
      script.onerror = ()=>{ loading3d = false; localStorage.setItem('site3d_enabled', '0'); update3dButton(false); nav3d.title = '3D background could not be loaded'; };
      document.head.appendChild(script);
    }
    nav3d.addEventListener('click', ()=>{
      const cur = nav3d.getAttribute('aria-pressed') === 'true';
      const next = !cur;
      update3dButton(next);
      localStorage.setItem('site3d_enabled', next? '1':'0');
      nav3d.title = next ? 'Disable optional 3D Background' : 'Enable optional 3D Background';
      if(!next){
        if(window.Site3D) window.Site3D.disable();
        return;
      }
      load3d();
    });
    if(enabled) load3d();
  }
})();
// Navbar scroll trace: update fill based on document scroll progress
(function(){
  const traceFill = document.getElementById('navTraceFill');
  if(!traceFill) return;
  function docHeight(){ return Math.max(document.body.scrollHeight, document.documentElement.scrollHeight); }
  function updateTrace(){
    const scrollY = window.scrollY || window.pageYOffset;
    const max = Math.max(0, docHeight() - window.innerHeight);
    const progress = max > 0 ? Math.min(1, scrollY / max) : 0;
    traceFill.style.transform = `translateY(-50%) scaleX(${progress})`;
  }
  let ticking = false;
  window.addEventListener('scroll', ()=>{ if(!ticking){ requestAnimationFrame(()=>{ updateTrace(); ticking=false; }); ticking=true; } });
  window.addEventListener('resize', updateTrace);
  // init
  updateTrace();
})();
/* ── CURSOR ── */
const cursor = document.getElementById('cursor');
const ring = document.getElementById('cursor-ring');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
if(cursor && ring && finePointer){
  document.addEventListener('mousemove', e => {
    document.body.classList.add('custom-cursor-active');
    cursor.style.left = ring.style.left = `${e.clientX}px`;
    cursor.style.top = ring.style.top = `${e.clientY}px`;
  }, { passive: true });
  document.querySelectorAll('a,button,.svc-card').forEach(el=>{
    el.addEventListener('mouseenter',()=>{
      cursor.style.width='20px'; cursor.style.height='20px';
      ring.style.width='54px'; ring.style.height='54px';
      ring.style.borderColor='rgba(0,0,0,0.7)';
    });
    el.addEventListener('mouseleave',()=>{
      cursor.style.width='12px'; cursor.style.height='12px';
      ring.style.width='36px'; ring.style.height='36px';
      ring.style.borderColor='rgba(0,0,0,0.45)';
    });
  });
}

/* ── PARTICLES ── */
const canvas = document.getElementById('particles');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const lowPowerDevice = (navigator.hardwareConcurrency || 2) <= 2 || (navigator.connection && /2g|slow-2g/.test(navigator.connection.effectiveType || ''));
if(canvas && finePointer && !motionPreference.matches && !lowPowerDevice){
  const ctx = canvas.getContext('2d', { alpha: true });
  if(ctx){
    let W=0,H=0,particles=[],frameId=0,lastFrame=0,running=false;
    function resize(){
      W=canvas.width=window.innerWidth;
      H=canvas.height=window.innerHeight;
      const count=Math.max(24, Math.min(44, Math.round(W/32)));
      particles=Array.from({length:count},()=>({
        x:Math.random()*W,y:Math.random()*H,
        vx:(Math.random()-0.5)*0.18,vy:(Math.random()-0.5)*0.18,
        r:Math.random()*1.3+0.3,a:Math.random()*0.3+0.04,
        c:Math.random()>0.6?'34,211,238':'129,140,248'
      }));
    }
    function render(now){
      if(!running || document.hidden) return;
      if(now-lastFrame<50){ frameId=requestAnimationFrame(render); return; }
      lastFrame=now;
      ctx.clearRect(0,0,W,H);
      particles.forEach(p=>{
        p.x+=p.vx;p.y+=p.vy;
        if(p.x<0||p.x>W)p.vx*=-1;
        if(p.y<0||p.y>H)p.vy*=-1;
        ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
        ctx.fillStyle=`rgba(${p.c},${p.a})`;ctx.fill();
      });
      for(let i=0;i<particles.length;i++) for(let j=i+1;j<particles.length;j++){
        const dx=particles[i].x-particles[j].x,dy=particles[i].y-particles[j].y,d2=dx*dx+dy*dy;
        if(d2<8100){ctx.beginPath();ctx.moveTo(particles[i].x,particles[i].y);ctx.lineTo(particles[j].x,particles[j].y);ctx.strokeStyle=`rgba(34,211,238,${0.035*(1-Math.sqrt(d2)/90)})`;ctx.lineWidth=.5;ctx.stroke();}
      }
      frameId=requestAnimationFrame(render);
    }
    function start(){if(running || document.hidden)return;running=true;frameId=requestAnimationFrame(render);}
    function stop(){running=false;cancelAnimationFrame(frameId);}
    resize();
    window.addEventListener('resize',resize,{passive:true});
    document.addEventListener('visibilitychange',()=>document.hidden?stop():start());
    start();
  }
}else if(canvas){ canvas.hidden=true; }

/* ── NAVBAR SCROLL ── */
window.addEventListener('scroll',()=>{
  document.getElementById('navbar').classList.toggle('scrolled', window.scrollY>50);
});

/* ── DEVICE FRAME MOUSE TILT ── */
const df = document.getElementById('deviceFrame');
if(df){
  df.closest('.hero-right').addEventListener('mousemove',e=>{
    const r=df.getBoundingClientRect();
    const cx=r.left+r.width/2, cy=r.top+r.height/2;
    const dx=(e.clientX-cx)/r.width*2;
    const dy=(e.clientY-cy)/r.height*2;
    df.style.transform=`rotateY(${dx*-12}deg) rotateX(${dy*8}deg) rotateZ(${dx*1}deg)`;
  });
  df.closest('.hero-right').addEventListener('mouseleave',()=>{
    df.style.transform='rotateY(-18deg) rotateX(8deg) rotateZ(2deg)';
  });
}

/* ── INTERSECTION OBSERVER — SERVICE ITEMS ── */
const items = document.querySelectorAll('.service-item');
const svcObserver = new IntersectionObserver(entries=>{
  entries.forEach(entry=>{
    if(entry.isIntersecting){
      entry.target.classList.add('visible');
      svcObserver.unobserve(entry.target);
    }
  });
},{threshold:0.15});
items.forEach(el=>svcObserver.observe(el));

/* ── STATS COUNTER ── */
const statNums = document.querySelectorAll('.stat-num[data-target]');
const statObserver = new IntersectionObserver(entries=>{
  entries.forEach(entry=>{
    if(entry.isIntersecting){
      const el=entry.target;
      const target=parseInt(el.dataset.target, 10);
      const suffix=target>3?'+':'';
      let current=0;
      const step=Math.max(1,Math.ceil(target/30));
      const timer=setInterval(()=>{
        current=Math.min(current+step,target);
        el.textContent=current+suffix;
        if(current>=target) clearInterval(timer);
      },50);
      statObserver.unobserve(el);
    }
  });
},{threshold:0.5});
statNums.forEach(el=>statObserver.observe(el));

const express=require('express'),request=require('supertest'),passport=require('passport');
const original={...process.env};let app,auth;
beforeAll(()=>{
 Object.assign(process.env,{GOOGLE_CLIENT_ID:'synthetic-id',GOOGLE_CLIENT_SECRET:'synthetic-secret',GOOGLE_CALLBACK_URL:'https://creatorstool.in/auth/google/callback',JWT_SECRET:'isolated-google-state-secret'});
 app=express();app.use(require('cookie-parser')());auth=jest.spyOn(passport,'authenticate').mockImplementation((provider,options)=>(req,res)=>res.json({authenticated:true,state:options.state}));app.use(require('../../routes/auth'));
});
afterAll(()=>{auth.mockRestore();process.env={...original};});
test('production Google entry switches to the callback host before issuing state',async()=>{
 const previous=process.env.NODE_ENV;process.env.NODE_ENV='production';
 try{const response=await request(app).get('/auth/google').set('Host','officialcreatoros.vercel.app');expect(response.status).toBe(302);expect(response.headers.location).toBe('https://creatorstool.in/auth/google');expect(response.headers['set-cookie']).toBeUndefined();}
 finally{process.env.NODE_ENV=previous;}
});
test('normal Google login issues a short-lived browser-bound state and rejects missing/wrong state',async()=>{
 const start=await request(app).get('/auth/google');expect(start.status).toBe(200);expect(start.body.state.length).toBeGreaterThanOrEqual(32);
 const cookie=start.headers['set-cookie'].find(x=>x.startsWith('google_oauth='));expect(cookie).toContain('HttpOnly');expect(cookie).toContain('SameSite=Lax');
 expect((await request(app).get('/auth/google/callback?code=fixture&state='+start.body.state)).headers.location).toBe('/login?error=google_failed');
 expect((await request(app).get('/auth/google/callback?code=fixture&state=wrong').set('Cookie',cookie.split(';')[0])).headers.location).toBe('/login?error=google_failed');
 const valid=await request(app).get('/auth/google/callback?code=fixture&state='+start.body.state).set('Cookie',cookie.split(';')[0]);expect(valid.status).toBe(200);expect(valid.body.authenticated).toBe(true);expect(valid.headers['set-cookie'].join(';')).toContain('google_oauth=;');
});

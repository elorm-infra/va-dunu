import {randomBytes} from 'node:crypto';
import {scope,roles,fixtureEmail,ownedUser,requireValue,jsonRequest} from './config.mjs';
export function authAdmin(key,publishableKey,fetchImpl=fetch){
  const headers={apikey:key,authorization:'Bearer '+key,'content-type':'application/json'};
  const admin=(path,method='GET',body)=>jsonRequest(scope.auth+'/auth/v1/admin/'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})},fetchImpl);
  async function list(){
    const users=[];
    for(let page=1;page<=20;page++){
      const data=await admin('users?page='+page+'&per_page=100');
      requireValue(Array.isArray(data.users),'AUTH_LIST_INVALID');users.push(...data.users);
      if(data.users.length<100)return users;
    }
    throw Error('AUTH_RECONCILIATION_LIMIT');
  }
  async function remove(run){
    const users=await list();
    for(const role of roles){
      const matches=users.filter(u=>u.email===fixtureEmail(run,role));
      for(const user of matches){
        requireValue(ownedUser(user,run,role),'AUTH_OWNERSHIP_MISMATCH');
        // Ban before deletion; API independently verifies live provider identity.
        await admin('users/'+user.id,'PUT',{ban_duration:'876000h'});
        await admin('users/'+user.id,'DELETE',{should_soft_delete:false});
      }
    }
    requireValue(!(await list()).some(u=>roles.some(role=>ownedUser(u,run,role))),'AUTH_CLEANUP_INCOMPLETE');
  }
  async function provision(run){
    const identities={};
    for(const role of roles){
      const email=fixtureEmail(run,role),password=randomBytes(32).toString('base64url')+'aA1!';
      const data=await admin('users','POST',{email,password,email_confirm:true,app_metadata:{va_dunu_qualification:run,qualification_role:role}});
      const user=data.user??data;
      requireValue(ownedUser(user,run,role)&&/^[0-9a-f-]{36}$/.test(user.id),'AUTH_CREATE_INVALID');
      identities[role]={id:user.id,email,password};
    }
    return identities;
  }
  async function signIn(identity){
    const data=await jsonRequest(scope.auth+'/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:publishableKey,'content-type':'application/json'},body:JSON.stringify({email:identity.email,password:identity.password})},fetchImpl);
    requireValue(data.user?.id===identity.id&&typeof data.access_token==='string','AUTH_SESSION_INVALID');
    return data.access_token;
  }
  async function signOut(token){await jsonRequest(scope.auth+'/auth/v1/logout?scope=global',{method:'POST',headers:{apikey:publishableKey,authorization:'Bearer '+token}},fetchImpl);}
  return {list,remove,provision,signIn,signOut};
}

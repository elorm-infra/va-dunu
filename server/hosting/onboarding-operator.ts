import type { Sql } from 'postgres';
import { HostingRuleError } from '../../packages/core/src/hosting/request.ts';
import { requireRule,obj,str,int } from './service.ts';
import type { HostingIdentity } from './service.ts';

// Separate, server-only operator pool and independently authorized operator identity.
// No public router. A regular marketplace session never confers operator access.
export function createProfessionalOperator(sql:Sql,verifyOperator:(token:string)=>Promise<HostingIdentity|null>){
  return async function review(token:string,applicationId:string,raw:unknown,expectedVersion:number){
    let identity:HostingIdentity|null;
    try{identity=await verifyOperator(token);}catch{throw new HostingRuleError('FORBIDDEN','Operator authorization required.');}
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    requireRule(identity&&uuid.test(identity.subject),'FORBIDDEN','Operator authorization required.');
    requireRule(uuid.test(applicationId),'INVALID','Invalid application reference.');
    const who=identity.subject,version=int(expectedVersion,0,2147483646);
    const p=obj(raw,['decision','reviewReference','checks']);
    const decision=p.decision,reference=str(p.reviewReference,200);
    requireRule(decision==='approved'||decision==='rejected'||decision==='published'||decision==='revoked','INVALID','Invalid decision.');
    if(decision==='approved'){
      const checks=obj(p.checks,['identity','business','foodSafety','insurance','serviceArea']);
      requireRule(['identity','business','foodSafety','insurance','serviceArea'].every(k=>checks[k]===true),'INVALID','All review checks must be recorded.');
    }else requireRule(p.checks===undefined,'INVALID','Unexpected review checks.');
    return sql.begin(async tx=>{
      await tx`SET LOCAL ROLE va_dunu_hosting_operator`;
      await tx`SET LOCAL statement_timeout='5s'`;
      await tx`SET LOCAL lock_timeout='2s'`;
      const [r]=await tx<{id:string;applicant:string;display_name:string;city:string;capacity:number;livefire:boolean;status:string;version:number;business_id:string|null}[]>`SELECT id,applicant,display_name,city,capacity,livefire,status,version,business_id FROM hosting_private.applications WHERE id=${applicationId}::uuid FOR UPDATE`;
      requireRule(r,'FORBIDDEN','Application unavailable.');
      requireRule(r.applicant.toLowerCase()!==who.toLowerCase(),'FORBIDDEN','Self-approval is prohibited.');
      requireRule(r.version===version,'STALE','Application changed; refresh.');
      requireRule(decision==='revoked'?r.status==='published':decision==='published'?r.status==='approved':r.status==='submitted','TRANSITION','Invalid review transition.');
      let businessId:string|null=null;
      if(decision==='published'){
        businessId='professional-'+r.id;
        await tx`INSERT INTO hosting_private.businesses(id,city,capacity,livefire,verified) VALUES (${businessId},${r.city},${r.capacity},${r.livefire},true)`;
        await tx`INSERT INTO hosting_private.profiles(business_id,display_name,published) VALUES (${businessId},${r.display_name},true)`;
        await tx`INSERT INTO hosting_private.memberships(business_id,subject,active) VALUES (${businessId},${r.applicant}::uuid,true)`;
      }
      if(decision==='revoked'){
        businessId=r.business_id;
        requireRule(businessId,'TRANSITION','Published application has no listing.');
        const hidden=await tx`UPDATE hosting_private.profiles SET published=false WHERE business_id=${businessId}`;
        requireRule(hidden.count===1,'TRANSITION','Published listing could not be withdrawn.');
      }
      const changed=await tx`UPDATE hosting_private.applications SET status=${decision},version=${version+1},business_id=${businessId} WHERE id=${r.id}::uuid AND version=${version}`;
      requireRule(changed.count===1,'STALE','Application changed; refresh.');
      await tx`INSERT INTO hosting_private.application_reviews(application_id,version,reviewer,decision,review_reference) VALUES (${r.id}::uuid,${version+1},${who}::uuid,${decision},${reference})`;
      return {id:r.id,status:decision,version:version+1,businessId};
    });
  };
}

export type ProfessionalApplicationStatus='submitted'|'approved'|'rejected'|'published'|'revoked';
export interface ProfessionalApplicationInput {
  displayName:string;
  city:string;
  capacity:number;
  livefire:boolean;
  specialty:string;
  acknowledgesReview:true;
}
export interface ProfessionalApplication extends ProfessionalApplicationInput {
  id:string;
  status:ProfessionalApplicationStatus;
  version:number;
  businessId:string|null;
}

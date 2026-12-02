import type { HostingRequest } from './request.ts';
export interface HostingDirectoryQuery {city:string;guests:number;service:HostingRequest['service'];cursor?:string}
export interface HostingBusinessCard {id:string;displayName:string;city:string;capacity:number;livefire:boolean}
export type HostingRequestScope='host'|'cook';
export type HostingRequestSummary=Pick<HostingRequest,'id'|'cookId'|'city'|'guests'|'eventDate'|'service'|'status'|'version'>;
export interface HostingPage<T>{items:T[];nextCursor:string|null}
export const HOSTING_PAGE_SIZE=20;
export function hostingPage<T extends {id:string}>(rows:T[]):HostingPage<T>{
  const items=rows.slice(0,HOSTING_PAGE_SIZE);
  return {items,nextCursor:rows.length>HOSTING_PAGE_SIZE?items[items.length-1].id:null};
}
export function hostingRequestSummary(r:HostingRequest):HostingRequestSummary{
  const {id,cookId,city,guests,eventDate,service,status,version}=r;
  return {id,cookId,city,guests,eventDate,service,status,version};
}

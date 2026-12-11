import { Component, OnInit } from "@angular/core";
import { CommonModule } from "@angular/common";
import { FormsModule } from "@angular/forms";
import { HttpClient, HttpHeaders } from "@angular/common/http";

type User={id:string;name:string;email:string;role:string};
type Incident={_id:string;type:string;description:string;location:string;severity:string;status:string;createdAt:string};
@Component({selector:"app-root",standalone:true,imports:[CommonModule,FormsModule],templateUrl:"./app.component.html"})
export class AppComponent implements OnInit {
 readonly api="http://localhost:3000/api"; csrf=""; user:User|null=null; error=""; notice=""; mode="login"; busy=false;
 form={name:"",email:"",password:"",phone:"",address:""}; report={type:"MEDICAL",severity:"MEDIUM",location:"",description:""}; incidents:Incident[]=[]; responders:Array<{_id:string;availability:string;user:{_id:string;name:string}}> = []; responder={name:"",email:"",password:"",phone:"",specialization:"GENERAL",assignedArea:""}; announcement={title:"",body:"",audience:"ALL"};
 constructor(private http:HttpClient){}
 ngOnInit(){this.refreshCsrf().then(()=>this.http.get<{user:User|null}>(this.api+"/auth/me",{withCredentials:true}).subscribe(r=>{this.user=r.user;this.load();}));}
 refreshCsrf(){return new Promise<void>((resolve)=>this.http.get<{csrfToken:string}>(this.api+"/csrf",{withCredentials:true}).subscribe({next:r=>{this.csrf=r.csrfToken;resolve();},error:()=>resolve()}));}
 headers(){return new HttpHeaders({"X-CSRF-Token":this.csrf});}
 submitAuth(){this.busy=true;this.error="";const body=this.mode==="login"?{email:this.form.email,password:this.form.password}:this.form;this.http.post<{user:User}>(this.api+"/auth/"+this.mode,body,{withCredentials:true,headers:this.headers()}).subscribe({next:async r=>{this.user=r.user;await this.refreshCsrf();this.busy=false;this.load();},error:e=>{this.error=e.error?.error?.message||"Authentication failed.";this.busy=false;}});}
 logout(){this.http.post(this.api+"/auth/logout",{},{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.user=null;this.incidents=[];this.refreshCsrf();},error:()=>this.error="Unable to sign out."});}
 load(){if(!this.user)return;this.http.get<{incidents:Incident[]}>(this.api+"/incidents",{withCredentials:true}).subscribe({next:r=>this.incidents=r.incidents,error:e=>this.error=e.error?.error?.message||"Could not load incidents."});if(this.user.role==="ADMIN")this.loadResponders();}
 loadResponders(){this.http.get<{responders:Array<{_id:string;availability:string;user:{_id:string;name:string}}> }>(this.api+"/responders",{withCredentials:true}).subscribe({next:r=>this.responders=r.responders,error:e=>this.error=e.error?.error?.message||"Could not load responders."});}
 createResponder(){this.http.post(this.api+"/responders",this.responder,{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.notice="Responder account created.";this.responder={name:"",email:"",password:"",phone:"",specialization:"GENERAL",assignedArea:""};this.loadResponders();},error:e=>this.error=e.error?.error?.message||"Could not create responder."});}
 assignIncident(id:string,responderId:string){if(!responderId)return;this.http.post(this.api+"/responders/incidents/"+id+"/assign",{responderId},{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.notice="Responder assigned.";this.load();},error:e=>this.error=e.error?.error?.message||"Assignment failed."});}
 publishAnnouncement(){this.http.post(this.api+"/announcements",this.announcement,{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.notice="Announcement published and notifications created.";this.announcement={title:"",body:"",audience:"ALL"};},error:e=>this.error=e.error?.error?.message||"Could not publish announcement."});}
 createIncident(){this.busy=true;this.http.post(this.api+"/incidents",this.report,{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.busy=false;this.notice="Incident report submitted.";this.report={type:"MEDICAL",severity:"MEDIUM",location:"",description:""};this.load();},error:e=>{this.busy=false;this.error=e.error?.error?.message||"Could not submit report."}});}
 setAvailability(value:string){this.http.patch(this.api+"/responders/me/availability",{availability:value},{withCredentials:true,headers:this.headers()}).subscribe({next:()=>this.notice="Availability updated.",error:e=>this.error=e.error?.error?.message||"Update failed."});}
 shareGps(){if(!navigator.geolocation){this.error="GPS is unavailable.";return;}navigator.geolocation.getCurrentPosition(p=>this.http.post(this.api+"/responders/me/location",{lat:p.coords.latitude,lng:p.coords.longitude},{withCredentials:true,headers:this.headers()}).subscribe({next:()=>this.notice="Location shared.",error:e=>this.error=e.error?.error?.message||"Location update failed."}),()=>this.error="Location permission denied.");}
 updateStatus(id:string,status:string){this.http.patch(this.api+"/incidents/"+id+"/status",{status},{withCredentials:true,headers:this.headers()}).subscribe({next:()=>{this.notice="Incident updated.";this.load();},error:e=>this.error=e.error?.error?.message||"Update failed."});}
}

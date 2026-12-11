import { bootstrapApplication } from "@angular/platform-browser";
import { AppComponent } from "./app/app.component";
import { provideHttpClient } from "@angular/common/http";
import { provideZoneChangeDetection } from "@angular/core";
bootstrapApplication(AppComponent,{providers:[provideHttpClient(),provideZoneChangeDetection({eventCoalescing:true})]}).catch(console.error);

import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';
import { AdminComponent } from './features/admin/admin.component';
import { ApprovalComponent } from './features/approval/approval.component';
import { LoginComponent } from './features/auth/login.component';
import { SignupComponent } from './features/auth/signup.component';
import { DateReportsComponent } from './features/date-reports/date-reports.component';
import { ReportEditorComponent } from './features/reports/report-editor.component';
import { TemplatesComponent } from './features/templates/templates.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'signup', component: SignupComponent },
  { path: 'reports', component: DateReportsComponent, canActivate: [authGuard] },
  { path: 'reports/:id', component: ReportEditorComponent, canActivate: [authGuard] },
  {
    path: 'templates',
    component: TemplatesComponent,
    canActivate: [roleGuard(['admin'])],
  },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [roleGuard(['admin'])],
  },
  {
    path: 'approval',
    component: ApprovalComponent,
    canActivate: [roleGuard(['admin'])],
  },
  { path: '', redirectTo: 'reports', pathMatch: 'full' },
  { path: '**', redirectTo: 'reports' },
];

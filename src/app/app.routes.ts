import { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/auth.guard';
import { AdminComponent } from './features/admin/admin.component';
import { LoginComponent } from './features/auth/login.component';
import { DateReportsComponent } from './features/date-reports/date-reports.component';
import { ReportEditorComponent } from './features/reports/report-editor.component';
import { StudentsComponent } from './features/students/students.component';
import { TemplatesComponent } from './features/templates/templates.component';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'reports', component: DateReportsComponent, canActivate: [authGuard] },
  { path: 'reports/:id', component: ReportEditorComponent, canActivate: [authGuard] },
  {
    path: 'students',
    component: StudentsComponent,
    canActivate: [roleGuard(['po', 'admin'])],
  },
  {
    path: 'templates',
    component: TemplatesComponent,
    canActivate: [roleGuard(['po', 'admin'])],
  },
  {
    path: 'admin',
    component: AdminComponent,
    canActivate: [roleGuard(['po', 'admin'])],
  },
  { path: '', redirectTo: 'reports', pathMatch: 'full' },
  { path: '**', redirectTo: 'reports' },
];

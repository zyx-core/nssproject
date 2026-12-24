import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { NssUser, UserRole } from '../models/nss.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  async listUnitUsers(_unitId: string): Promise<NssUser[]> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    const res = await firstValueFrom(
      this.http.get<{ users: NssUser[] }>('/api/users/role?list=1', { headers }),
    );
    return res.users || [];
  }

  async assignRole(
    targetUid: string,
    role: UserRole,
    active = true,
    name?: string,
    email?: string,
  ): Promise<void> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    await firstValueFrom(
      this.http.post('/api/users/role', { targetUid, role, active, name, email }, { headers }),
    );
  }
}

import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { FirebaseService } from '../firebase.service';
import { NssUser, UserRole } from '../models/nss.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly fb = inject(FirebaseService);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  async listUnitUsers(unitId: string): Promise<NssUser[]> {
    const snap = await getDocs(
      query(collection(this.fb.db, 'users'), where('unitId', '==', unitId)),
    );
    return snap.docs.map((d) => ({ ...(d.data() as NssUser), userId: d.id }));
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

import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { collection, doc, getDocs, orderBy, query, setDoc, where } from 'firebase/firestore';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth.service';
import { FirebaseService } from '../firebase.service';
import { NssUnit, NssUser, UserRole } from '../models/nss.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly fb = inject(FirebaseService);
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);

  async listUnits(): Promise<NssUnit[]> {
    const snap = await getDocs(query(collection(this.fb.db, 'units'), orderBy('name', 'asc')));
    return snap.docs.map((d) => ({ ...(d.data() as NssUnit), unitId: d.id }));
  }

  async createUnit(name: string, college: string): Promise<NssUnit> {
    const ref = doc(collection(this.fb.db, 'units'));
    const unit: NssUnit = {
      unitId: ref.id,
      name: name.trim(),
      college: college.trim(),
      createdAt: new Date().toISOString(),
    };
    await setDoc(ref, unit);
    return unit;
  }

  async listUsers(unitId?: string): Promise<NssUser[]> {
    const usersCol = collection(this.fb.db, 'users');
    const q = unitId
      ? query(usersCol, where('unitId', '==', unitId))
      : query(usersCol, orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as NssUser), userId: d.id }));
  }

  async assignRole(
    targetUid: string,
    role: UserRole,
    unitId: string | null,
    active = true,
  ): Promise<void> {
    const token = await this.auth.getIdToken();
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    await firstValueFrom(
      this.http.post('/api/users/role', { targetUid, role, unitId, active }, { headers }),
    );
  }
}

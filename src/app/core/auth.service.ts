import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, orderBy, query, setDoc } from 'firebase/firestore';
import { FirebaseService } from './firebase.service';
import { NssUnit, NssUser, UserRole } from './models/nss.models';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly fb = inject(FirebaseService);
  private readonly router = inject(Router);

  readonly firebaseUser = signal<User | null>(null);
  readonly profile = signal<NssUser | null>(null);
  readonly role = signal<UserRole>('pending');
  readonly unitId = signal<string | null>(null);
  readonly authReady = signal(false);

  readonly isSignedIn = computed(() => this.firebaseUser() !== null);
  readonly isAdmin = computed(() => this.role() === 'admin' && this.unitId() !== null);
  readonly isVolunteer = computed(() => this.role() === 'volunteer' && this.unitId() !== null);
  readonly hasUnitAccess = computed(
    () =>
      (this.role() === 'admin' || this.role() === 'volunteer') &&
      this.unitId() !== null &&
      this.profile()?.active !== false,
  );

  constructor() {
    onAuthStateChanged(this.fb.auth, async (user) => {
      this.firebaseUser.set(user);
      if (!user) {
        this.profile.set(null);
        this.role.set('pending');
        this.unitId.set(null);
        this.authReady.set(true);
        return;
      }

      await this.syncUserSession(user, false);
      this.authReady.set(true);
    });
  }

  async listAvailableUnits(): Promise<NssUnit[]> {
    const snap = await getDocs(query(collection(this.fb.db, 'units'), orderBy('name', 'asc')));
    return snap.docs.map((d) => ({ ...(d.data() as NssUnit), unitId: d.id }));
  }

  async syncUserSession(user: User, forceRefresh = false): Promise<void> {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    const rawRole = tokenResult.claims['role'] as string | undefined;
    const claimRole: UserRole =
      rawRole === 'admin' || rawRole === 'volunteer' ? rawRole : 'pending';
    const claimUnitId = (tokenResult.claims['unitId'] as string | undefined) ?? null;

    this.role.set(claimRole);
    this.unitId.set(claimUnitId);

    const userRef = doc(this.fb.db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const now = new Date().toISOString();
      const newProfile: NssUser = {
        userId: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'NSS Volunteer',
        email: user.email || '',
        role: 'pending',
        unitId: claimUnitId,
        active: claimRole !== 'pending',
        createdAt: now,
        lastActiveAt: now,
      };
      await setDoc(userRef, newProfile);
      this.profile.set(newProfile);
    } else {
      this.profile.set(snap.data() as NssUser);
    }
  }

  async signInWithGoogle(): Promise<void> {
    const provider = new GoogleAuthProvider();
    await signInWithPopup(this.fb.auth, provider);
    await this.router.navigateByUrl('/reports');
  }

  async signInWithEmail(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(this.fb.auth, email.trim(), password);
    await this.router.navigateByUrl('/reports');
  }

  async registerPendingVolunteer(
    name: string,
    email: string,
    password: string,
    requestedUnitId: string | null,
  ): Promise<void> {
    const cred = await createUserWithEmailAndPassword(this.fb.auth, email.trim(), password);
    const cleanName = name.trim();
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName });
    }

    const now = new Date().toISOString();
    const profile: NssUser = {
      userId: cred.user.uid,
      name: cleanName || email.split('@')[0] || 'NSS Volunteer',
      email: cred.user.email || email.trim(),
      role: 'pending',
      unitId: requestedUnitId || null,
      active: false,
      createdAt: now,
      lastActiveAt: now,
    };
    await setDoc(doc(this.fb.db, 'users', cred.user.uid), profile);
    this.profile.set(profile);
    this.role.set('pending');
    this.unitId.set(null);
  }

  async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(this.fb.auth, email.trim());
  }

  async getIdToken(): Promise<string> {
    const user = this.fb.auth.currentUser;
    if (!user) throw new Error('User not authenticated.');
    return user.getIdToken();
  }

  async refreshClaims(): Promise<void> {
    const user = this.fb.auth.currentUser;
    if (user) {
      await this.syncUserSession(user, true);
    }
  }

  async logout(): Promise<void> {
    await signOut(this.fb.auth);
    await this.router.navigateByUrl('/login');
  }
}

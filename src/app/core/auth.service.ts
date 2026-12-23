import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { FirebaseService } from './firebase.service';
import { NssUser, UserRole } from './models/nss.models';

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
  readonly isAdmin = computed(() => this.role() === 'admin');
  readonly isPO = computed(() => this.role() === 'po');
  readonly isVolunteer = computed(() => this.role() === 'volunteer');
  readonly hasUnitAccess = computed(
    () => this.role() === 'admin' || (this.role() !== 'pending' && this.unitId() !== null),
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

  async syncUserSession(user: User, forceRefresh = false): Promise<void> {
    const tokenResult = await user.getIdTokenResult(forceRefresh);
    const claimRole = (tokenResult.claims['role'] as UserRole | undefined) ?? 'pending';
    const claimUnitId = (tokenResult.claims['unitId'] as string | undefined) ?? null;

    this.role.set(claimRole);
    this.unitId.set(claimUnitId);

    const userRef = doc(this.fb.db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const now = new Date().toISOString();
      const newProfile: NssUser = {
        userId: user.uid,
        name: user.displayName || user.email?.split('@')[0] || 'NSS User',
        email: user.email || '',
        role: claimRole,
        unitId: claimUnitId,
        active: true,
        createdAt: now,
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
    await signInWithEmailAndPassword(this.fb.auth, email, password);
    await this.router.navigateByUrl('/reports');
  }

  async registerWithEmail(name: string, email: string, password: string): Promise<void> {
    const cred = await createUserWithEmailAndPassword(this.fb.auth, email, password);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    await this.syncUserSession(cred.user, false);
    await this.router.navigateByUrl('/reports');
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

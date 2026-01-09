// src/app/services/auth.service.ts
import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap, catchError, throwError, map } from 'rxjs';
import { environment } from '../../environments/environment';

export interface User {
  id: string;
  email: string;
  username: string;
  firstName?: string;
  lastName?: string;
  role: string;
  isEmailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
}

interface AuthResponse {
  status: string;
  data: {
    user: User;
    accessToken: string;
    refreshToken: string;
    requiresTwoFactor?: boolean;
  };
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  // Signals
  private userSignal = signal<User | null>(null);
  private loadingSignal = signal<boolean>(false);
  private errorSignal = signal<string | null>(null);
  private requires2FASignal = signal<boolean>(false);

  // Public computed signals
  user = this.userSignal.asReadonly();
  loading = this.loadingSignal.asReadonly();
  error = this.errorSignal.asReadonly();
  requires2FA = this.requires2FASignal.asReadonly();
  isAuthenticated = computed(() => !!this.userSignal());

  // Temp storage for 2FA
  private tempEmail: string | null = null;
  private tempPassword: string | null = null;

  constructor(
    private http: HttpClient,
    private router: Router
  ) {
    const token = localStorage.getItem('accessToken');
    if (token) {
      this.getCurrentUser().subscribe();
    }
  }

  login(email: string, password: string): Observable<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, {
      email,
      password
    }).pipe(
      map(response => {
        const data = response.data;

        if (data.requiresTwoFactor) {
          this.requires2FASignal.set(true);
          this.tempEmail = email;
          this.tempPassword = password;
          this.loadingSignal.set(false);
        } else {
          this.setAuthData(data.user, data.accessToken, data.refreshToken);
        }
      }),
      catchError(err => {
        this.loadingSignal.set(false);
        this.errorSignal.set(err.error?.message || 'Login failed');
        return throwError(() => err);
      })
    );
  }

  register(userData: {
    email: string;
    username: string;
    password: string;
    firstName?: string;
    lastName?: string;
  }): Observable<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/register`, userData).pipe(
      map(response => {
        const data = response.data;
        this.setAuthData(data.user, data.accessToken, data.refreshToken);
      }),
      catchError(err => {
        this.loadingSignal.set(false);
        this.errorSignal.set(err.error?.message || 'Registration failed');
        return throwError(() => err);
      })
    );
  }

  verify2FA(email: string, password: string, token: string): Observable<void> {
    this.loadingSignal.set(true);
    this.errorSignal.set(null);

    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/verify-2fa`, {
      email,
      password,
      token
    }).pipe(
      map(response => {
        const data = response.data;
        this.setAuthData(data.user, data.accessToken, data.refreshToken);
        this.requires2FASignal.set(false);
        this.tempEmail = null;
        this.tempPassword = null;
      }),
      catchError(err => {
        this.loadingSignal.set(false);
        this.errorSignal.set(err.error?.message || '2FA verification failed');
        return throwError(() => err);
      })
    );
  }

  logout(): Observable<void> {
    const refreshToken = localStorage.getItem('refreshToken');
    
    return this.http.post<void>(`${environment.apiUrl}/auth/logout`, {
      refreshToken
    }).pipe(
      tap(() => {
        this.clearAuthData();
        this.router.navigate(['/login']);
      }),
      catchError(err => {
        this.clearAuthData();
        this.router.navigate(['/login']);
        return throwError(() => err);
      })
    );
  }

  getCurrentUser(): Observable<void> {
    return this.http.get<{ status: string; data: { user: User } }>(`${environment.apiUrl}/auth/me`).pipe(
      map(response => {
        this.userSignal.set(response.data.user);
      }),
      catchError(err => {
        this.clearAuthData();
        return throwError(() => err);
      })
    );
  }

  clearError(): void {
    this.errorSignal.set(null);
  }

  private setAuthData(user: User, accessToken: string, refreshToken: string): void {
    localStorage.setItem('accessToken', accessToken);
    localStorage.setItem('refreshToken', refreshToken);
    this.userSignal.set(user);
    this.loadingSignal.set(false);
  }

  private clearAuthData(): void {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    this.userSignal.set(null);
    this.requires2FASignal.set(false);
    this.tempEmail = null;
    this.tempPassword = null;
  }

  getAccessToken(): string | null {
    return localStorage.getItem('accessToken');
  }

  getRefreshToken(): string | null {
    return localStorage.getItem('refreshToken');
  }
}
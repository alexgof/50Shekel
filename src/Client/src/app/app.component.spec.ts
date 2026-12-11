import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AppComponent } from './app.component';

// Scenario IDs (U1–U7) match "Test scenarios" in PLAN.md.
describe('AppComponent', () => {
  let fixture: ComponentFixture<AppComponent>;
  let app: AppComponent;
  let http: HttpTestingController;

  const haifa = { code: '4000', he: 'חיפה', en: 'Haifa' };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()]
    }).compileComponents();
    fixture = TestBed.createComponent(AppComponent);
    app = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges(); // runs ngOnInit
    http.expectOne(r => r.url.endsWith('/israel-localities.json')).flush([haifa]);
    http.expectOne(r => r.url.endsWith('/auth/me')).flush(null, { status: 401, statusText: 'Unauthorized' });
  });

  afterEach(() => http.verify());

  function fillValidListing(): void {
    app.openListingEditor();
    app.city = 'חיפה';
    app.selectedRegions = ['חיפה'];
    app.description = 'Test';
  }

  it('U6: shows preview cards when the API is down', () => {
    http.expectOne(r => r.url.endsWith('/listings')).error(new ProgressEvent('error'));
    expect(app.listings.length).toBeGreaterThan(0);
    expect(app.isLoading).toBeFalse();
  });

  describe('with the listings loaded', () => {
    beforeEach(() => http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] }));

    it('U4: English and Russian are left-to-right; Hebrew and Arabic are right-to-left', () => {
      const dirs = (['en', 'ru', 'ar', 'he'] as const).map(language => { app.setLanguage(language); return document.documentElement.dir; });
      expect(dirs).toEqual(['ltr', 'ltr', 'rtl', 'rtl']);
    });

    it('U7: accepts Israeli phone numbers and rejects others', () => {
      const valid = (value: string) => (app as unknown as { isValidIsraeliPhoneNumber(v: string): boolean }).isValidIsraeliPhoneNumber(value);
      expect(['050-123-4567', '+972-50-123-4567', '02-6234567'].map(valid)).toEqual([true, true, true]);
      expect(['123', '+1 555 1234', '050+1234567', '01-1234567'].map(valid)).toEqual([false, false, false, false]);
    });

    it('rejects a start time after the end time on the same day', () => {
      app.fromDate = '2027-01-01'; app.toDate = '2027-01-01';
      app.workDetails = { fromTime: '15:00', toTime: '09:00' };
      expect(app.hasInvalidDateTimeRange).toBeTrue();
      app.workDetails = { fromTime: '09:00', toTime: '15:00' };
      expect(app.hasInvalidDateTimeRange).toBeFalse();
    });

    it('U1: saving while signed out opens the sign-up window on top and keeps the draft', () => {
      fillValidListing();
      fixture.detectChanges();
      const form = fixture.nativeElement.querySelector('.listing-modal form') as HTMLFormElement;
      form.dispatchEvent(new Event('submit'));
      fixture.detectChanges();
      const auth = fixture.nativeElement.querySelector('.auth-backdrop') as HTMLElement;
      const listing = fixture.nativeElement.querySelector('.listing-modal').closest('.modal-backdrop') as HTMLElement;
      expect(auth).withContext('sign-up window').not.toBeNull();
      expect(Number(getComputedStyle(auth).zIndex)).toBeGreaterThan(Number(getComputedStyle(listing).zIndex));
      expect(app.description).toBe('Test');
    });

    it('U3: a cleared time is sent as empty, not as text', () => {
      app.currentUser = { loginName: 'tester', role: 'Both', membershipActive: false };
      fillValidListing();
      app.workDetails = { fromTime: '', toTime: '' };
      app.submitListing();
      const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/listings'));
      expect(req.request.body.workDetails.fromTime).toBeNull();
      expect(req.request.body.workDetails.toTime).toBeNull();
      req.flush({ id: 1 }, { status: 201, statusText: 'Created' });
      http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
      expect(app.listingOpen).toBeFalse();
    });

    it('U2: an expired login opens the login window instead of an error', () => {
      app.currentUser = { loginName: 'tester', role: 'Both', membershipActive: false };
      fillValidListing();
      app.submitListing();
      http.expectOne(r => r.method === 'POST' && r.url.endsWith('/listings')).flush(null, { status: 401, statusText: 'Unauthorized' });
      expect(app.currentUser).toBeUndefined();
      expect(app.authOpen).toBeTrue();
      expect(app.registerMode).toBeFalse();
      expect(app.listingError).toBe('');
    });

    it('requires a city from the list before saving', () => {
      app.currentUser = { loginName: 'tester', role: 'Both', membershipActive: false };
      fillValidListing();
      app.city = 'Atlantis';
      app.submitListing();
      expect(app.listingError).toBe(app.t('selectCity'));
    });
  });
});

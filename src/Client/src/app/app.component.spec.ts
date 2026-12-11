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
  it('U8: sends per-field filters and sort to the API', () => {
    http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.filters = { ...app.filters, status: 'Paused', cities: ['4000'], minPrice: 100 };
    app.toggleSort('price');
    const req = http.expectOne(r => r.url.endsWith('/listings'));
    expect(req.request.params.get('status')).toBe('Paused');
    expect(req.request.params.getAll('cities')).toEqual(['חיפה', 'Haifa']);
    expect(req.request.params.get('minPrice')).toBe('100');
    expect(req.request.params.get('sort')).toBe('price');
    expect(req.request.params.get('dir')).toBe('asc');
    req.flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.toggleSort('price');
    const again = http.expectOne(r => r.url.endsWith('/listings'));
    expect(again.request.params.get('dir')).toBe('desc');
    again.flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
  });

  it('U9: preview cards filter and sort by field when the API is down', () => {
    http.expectOne(r => r.url.endsWith('/listings')).error(new ProgressEvent('error'));
    app.sortField = 'price'; app.sortDir = 'desc'; app.filters = { ...app.filters, minPrice: 50 };
    app.loadListings();
    http.expectOne(r => r.url.endsWith('/listings')).error(new ProgressEvent('error'));
    const prices = app.listings.map(item => item.startingPriceShekels);
    expect(prices).toEqual([120, 80]);
  });

  it('U10: address and phone only for paying members', () => {
    http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.currentUser = { loginName: 'c', role: 'Customer', membershipActive: false };
    expect(app.canViewListingDetails).toBeFalse();
    app.currentUser = { loginName: 'm', role: 'Provider', membershipActive: true };
    expect(app.canViewListingDetails).toBeTrue();
  });

  it('U11: new listing is Waiting and the chosen status is sent', () => {
    http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.openListingEditor();
    expect(app.listingStatus).toBe('Waiting');
    app.openListingEditor({ id: 7, kind: 'Request', city: 'חיפה', region: 'חיפה', helpType: 'x', description: 'd', status: 'Paused' });
    expect(app.listingStatus).toBe('Paused');
    expect(app.statusLabel({ id: 8, kind: 'Offer', city: '', region: '', helpType: '', description: '' })).toBe(app.t('statusWaiting'));
  });
  it('U14: region narrows the city list; no region lists every city', () => {
    http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.cities = [
      { code: '4000', he: 'חיפה', en: 'HAIFA', region: 'חיפה' },
      { code: '3000', he: 'ירושלים', en: 'JERUSALEM', region: 'ירושלים' },
      { code: '3780', he: 'ביתר עילית', en: 'BETAR ILLIT' }
    ];
    expect(app.filterCityOptions.length).toBe(3);
    app.filters = { ...app.filters, region: 'חיפה' };
    expect(app.filterCityOptions.map(c => c.code)).toEqual(['4000']);
    app.toggleFilterCity('4000', true);
    app.filters = { ...app.filters, region: 'ירושלים' };
    app.regionChanged();
    expect(app.filters.cities).toEqual([]);
    expect(app.filterCityOptions.map(c => c.code)).toEqual(['3000']);
  });
  it('U15: job city is saved in Hebrew and shown in the page language', () => {
    http.expectOne(r => r.url.endsWith('/listings')).flush({ page: 1, pageSize: 20, totalCount: 0, items: [] });
    app.cities = [{ code: '5000', he: 'תל אביב - יפו', en: 'TEL AVIV - YAFO', region: 'תל אביב' }];
    app.setLanguage('en');
    expect(app.cityLabel('תל אביב - יפו')).toBe('Tel Aviv - Yafo');
    expect(app.regionsLabel('מרכז, חיפה')).toBe('Central District, Haifa District');
    app.setLanguage('he');
    expect(app.cityLabel('TEL AVIV - YAFO')).toBe('תל אביב - יפו');
    app.setLanguage('en');
    app.currentUser = { loginName: 'u', role: 'Both', membershipActive: false };
    app.openListingEditor();
    app.city = 'Tel Aviv - Yafo'; app.selectedRegions = ['תל אביב']; app.description = 'Test';
    app.submitListing();
    const req = http.expectOne(r => r.method === 'POST' && r.url.endsWith('/listings'));
    expect(req.request.body.city).toBe('תל אביב - יפו');
    req.flush({ errors: { startingPriceShekels: ['x'] } }, { status: 400, statusText: 'Bad Request' });
    expect(app.listingError).toBe(app.t('priceTooLow'));
  });
});

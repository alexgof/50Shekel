import { Component, HostListener, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';

type Language = 'he' | 'en' | 'ru' | 'ar';
type AccountRole = 'Customer' | 'Provider' | 'Both';
type ListingKind = 'Request' | 'Offer';
interface IsraeliLocality { code: string; he: string; en: string; region?: string; }
type CopyKey = 'home' | 'browse' | 'plans' | 'login' | 'join' | 'title' | 'intro' | 'post' | 'how' | 'how1' | 'how2' | 'how3' | 'latest' | 'search' | 'searchHint' | 'all' | 'requests' | 'offers' | 'request' | 'offer' | 'from' | 'until' | 'details' | 'weekly' | 'monthly' | 'yearly' | 'choose' | 'username' | 'password' | 'phone' | 'role' | 'customer' | 'provider' | 'both' | 'register' | 'price' | 'city' | 'region' | 'helpType' | 'description' | 'publish' | 'cancel' | 'needPhone' | 'membershipNote' | 'connect' | 'empty' | 'page' | 'demo' | 'logout' | 'invalidPhone' | 'invalidPassword' | 'usernameTaken' | 'registrationError' | 'authError' | 'selectRegion' | 'selectCity' | 'edit' | 'saveChanges' | 'workCategory' | 'computerRepair' | 'petCare' | 'lessons' | 'dogWalking' | 'furniture' | 'removeItems' | 'transport' | 'yardWork' | 'vehicleHelp' | 'other' | 'itemName' | 'itemSize' | 'fromTime' | 'toTime' | 'fromAddress' | 'toAddress' | 'fromFloor' | 'toFloor' | 'workDetailsNote' | 'invalidDateTimeRange' | 'listingType' | 'dates' | 'activeOn' | 'minPrice' | 'maxPrice' | 'clearFilters' | 'sortHint' | 'newest' | 'filterBy' | 'any' | 'membersOnly' | 'status' | 'statusWaiting' | 'statusPaused' | 'statusFinished' | 'allCities' | 'citySearchHint' | 'clearSelection' | 'selected' | 'priceTooLow' | 'saveError' | 'priceFrom';
type ListingStatus = 'Waiting' | 'Paused' | 'Finished';
type SortField = 'newest' | 'status' | 'kind' | 'category' | 'city' | 'region' | 'description' | 'date' | 'price';
interface ListingFilters { status: string; category: string; cities: string[]; region: string; description: string; date: string; minPrice: number | null; maxPrice: number | null; }
const EMPTY_FILTERS: ListingFilters = { status: '', category: '', cities: [], region: '', description: '', date: '', minPrice: null, maxPrice: null };
interface ListingWorkDetails { itemName?: string | null; itemSize?: string | null; fromTime?: string | null; toTime?: string | null; fromAddress?: string | null; toAddress?: string | null; fromFloor?: number | null; toFloor?: number | null; }
interface Listing { id: number; kind: ListingKind; city: string; region: string; helpType: string; description: string; workCategory?: string; workDetails?: ListingWorkDetails; fromDate?: string; toDate?: string; startingPriceShekels?: number; hasCar?: boolean; carType?: string; profession?: string; hasDiploma?: boolean; experienceYears?: number; phoneNumber?: string; street?: string; homeNumber?: string; entranceCode?: string; floor?: number; hasElevator?: boolean; fitsInElevator?: boolean; canEdit?: boolean; status?: ListingStatus; demo?: boolean; }
interface PagedListings { page: number; pageSize: number; totalCount: number; items: Listing[]; }
interface AuthResult { loginName: string; role: string; membershipActive: boolean; }
declare global {
  interface Window { fiftyShekelConfig?: { apiBaseUrl?: string } }
}
const API = window.fiftyShekelConfig?.apiBaseUrl ?? 'http://localhost:5095/api';
const WORDS: Record<Language, Partial<Record<CopyKey, string>>> = {
  he: { home:'ראשי',browse:'חיפוש עזרה',plans:'מנוי',login:'כניסה',join:'הצטרפות',title:'עזרה קטנה יכולה לעשות הבדל גדול.',intro:'מצאו עזרה מעשית בסביבה או הציעו את הכישורים והזמן שלכם. מתחברים ישירות בטלפון.',post:'פרסום בקשה או הצעה',how:'איך זה עובד',how1:'פרסמו בקשה או הצעה',how2:'יוצרים קשר ישירות בטלפון',how3:'משלמים לספק עבור העבודה',latest:'עזרה בסביבה',search:'חיפוש',searchHint:'חיפוש עיר, מיומנות או תיאור',all:'הכל',requests:'בקשות',offers:'הצעות',request:'בקשה',offer:'הצעה',from:'מתאריך',until:'עד',details:'התחברו לצפייה בפרטים',weekly:'שבועי',monthly:'חודשי',yearly:'שנתי',choose:'בחירת מסלול',username:'שם משתמש',password:'סיסמה',phone:'טלפון ליצירת קשר',role:'אני רוצה',customer:'לבקש עזרה',provider:'להציע עזרה',both:'שניהם',register:'יצירת חשבון',price:'מחיר התחלתי (₪)',city:'עיר',region:'אזור',helpType:'סוג העזרה',description:'תיאור',publish:'שמירה',cancel:'ביטול',needPhone:'לקוחות חייבים להזין מספר טלפון אמיתי.',membershipNote:'התשלום המקוון יתווסף בהמשך. מחיר העבודה משולם ישירות לספק.',connect:'אנשים מקומיים · קשר טלפוני ישיר',empty:'לא נמצאו מודעות.',page:'עמוד',demo:'תצוגה מקדימה',logout:'יציאה',invalidPhone:'מספר הטלפון אינו בפורמט ישראלי תקין. הזינו למשל 050-123-4567 או +972-50-123-4567.',invalidPassword:'הסיסמה צריכה להכיל לפחות 10 תווים, אות גדולה ואות קטנה ומספר.',usernameTaken:'שם המשתמש כבר קיים. בחרו שם אחר.',registrationError:'בדקו את שם המשתמש, הסיסמה ומספר הטלפון ונסו שוב.',authError:'לא ניתן להשלים את הפעולה. בדקו את הפרטים ונסו שוב.',selectRegion:'בחרו אזור אחד לפחות.',selectCity:'בחרו עיר מהרשימה.',edit:'עריכה',saveChanges:'שמירת השינויים',workCategory:'סוג העבודה',computerRepair:'תיקון תקלת מחשב',petCare:'עזרה עם חיות מחמד',lessons:'שיעורים או לימוד שפות',dogWalking:'טיול עם כלב',furniture:'הרכבה או פירוק רהיטים',removeItems:'פינוי רהיטים או מכשירים ישנים',transport:'נסיעה או העברה ממקום למקום',other:'אחר — פירוט בתיאור',itemName:'שם או סוג הפריט',itemSize:'גודל הפריט',fromTime:'משעה',toTime:'עד שעה',invalidDateTimeRange:'תאריך ושעת ההתחלה חייבים להיות לפני תאריך ושעת הסיום.',fromAddress:'כתובת מוצא',toAddress:'כתובת יעד',fromFloor:'מקומה או מפלס',toFloor:'לקומה או מפלס',workDetailsNote:'הפרטים האלה אופציונליים. תארו את העבודה בתיבת התיאור.',yardWork:'עזרה בחצר או בגינה',vehicleHelp:'עזרה ברכב או החלפת גלגל' },
  en: { home:'Home',browse:'Browse help',plans:'Membership',login:'Log in',join:'Join 50Shekel',title:'A little help can make a big difference.',intro:'Find practical help nearby, or offer the skills and time you have. Connect directly by phone.',post:'Post a request or offer',how:'How it works',how1:'Post a request or offer',how2:'Connect directly by phone',how3:'Pay the provider for the work',latest:'Help nearby',search:'Search',searchHint:'Search city, skill, or description',all:'All',requests:'Requests',offers:'Offers',request:'Request',offer:'Offer',from:'From',until:'Until',details:'Sign in to view contact details',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly',choose:'Choose plan',username:'Login name',password:'Password',phone:'Contact phone',role:'I want to',customer:'Request help',provider:'Offer help',both:'Both',register:'Create account',price:'Starting price (₪)',city:'City',region:'Region',helpType:'Type of help',description:'Description',publish:'Save listing',cancel:'Cancel',needPhone:'Customers must enter a real phone number.',membershipNote:'Online payment will come later. Work payment goes directly to the provider.',connect:'Local people · Direct phone contact',empty:'No listings found.',page:'Page',demo:'Preview',logout:'Sign out',invalidPhone:'This phone number is not in a valid Israeli format. Enter 050-123-4567 or +972-50-123-4567.',invalidPassword:'Use at least 10 characters, including uppercase and lowercase letters and a number.',usernameTaken:'That login name is already in use. Choose another.',registrationError:'Check the login name, password, and phone number, then try again.',authError:'Could not complete this action. Check your details and try again.',selectRegion:'Select at least one region.',selectCity:'Choose a city from the list.',edit:'Edit',saveChanges:'Save changes',workCategory:'Type of help',computerRepair:'Fix a computer problem',petCare:'Help with pets',lessons:'Lessons or language learning',dogWalking:'Dog walking',furniture:'Assemble or disassemble furniture',removeItems:'Remove old furniture or appliances',transport:'Trip or transport between places',other:'Other — describe it below',itemName:'Item name or type',itemSize:'Item size or dimensions',fromTime:'From time',toTime:'To time',invalidDateTimeRange:'The start date and time must be earlier than the end date and time.',fromAddress:'From address',toAddress:'To address',fromFloor:'From floor or level',toFloor:'To floor or level',workDetailsNote:'These details are optional. Describe the work in the description box.',yardWork:'Yard or garden help',vehicleHelp:'Car help or change a wheel' },
  ru: { home:'Главная',browse:'Найти помощь',plans:'Подписка',login:'Войти',join:'Присоединиться',title:'Даже небольшая помощь важна.',intro:'Найдите помощь поблизости или предложите свои навыки и время. Свяжитесь напрямую по телефону.',post:'Создать запрос или предложение',how:'Как это работает',how1:'Создайте запрос или предложение',how2:'Свяжитесь по телефону',how3:'Оплатите работу поставщику',latest:'Помощь рядом',search:'Поиск',searchHint:'Город, навык или описание',all:'Все',requests:'Запросы',offers:'Предложения',request:'Запрос',offer:'Предложение',from:'С',until:'До',details:'Войдите, чтобы увидеть контакты',weekly:'Неделя',monthly:'Месяц',yearly:'Год',choose:'Выбрать план',username:'Имя для входа',password:'Пароль',phone:'Телефон для связи',role:'Я хочу',customer:'Запрашивать помощь',provider:'Предлагать помощь',both:'Оба варианта',register:'Создать аккаунт',price:'Начальная цена (₪)',city:'Город',region:'Регион',helpType:'Вид помощи',description:'Описание',publish:'Сохранить',cancel:'Отмена',needPhone:'Клиентам нужно указать реальный номер телефона.',membershipNote:'Онлайн-оплата появится позже. Оплата за работу идет поставщику.',connect:'Местные жители · Прямой звонок',empty:'Объявлений нет.',page:'Страница',demo:'Предпросмотр',logout:'Выйти',invalidPhone:'Номер телефона имеет неверный израильский формат. Введите 050-123-4567 или +972-50-123-4567.',invalidPassword:'Пароль должен содержать не менее 10 символов, заглавную и строчную буквы, а также цифру.',usernameTaken:'Это имя для входа уже занято. Выберите другое.',registrationError:'Проверьте имя для входа, пароль и номер телефона.',authError:'Не удалось выполнить действие. Проверьте данные и повторите попытку.',selectRegion:'Выберите хотя бы один регион.',selectCity:'Выберите город из списка.',edit:'Изменить',saveChanges:'Сохранить изменения',workCategory:'Вид помощи',computerRepair:'Ремонт компьютера',petCare:'Помощь с домашними животными',lessons:'Уроки или изучение языков',dogWalking:'Выгул собак',furniture:'Сборка или разборка мебели',removeItems:'Вывоз старой мебели или техники',transport:'Поездка или перевозка между адресами',other:'Другое — опишите ниже',itemName:'Название или тип предмета',itemSize:'Размер или габариты',fromTime:'Время с',toTime:'Время до',invalidDateTimeRange:'Дата и время начала должны быть раньше даты и времени окончания.',fromAddress:'Адрес отправления',toAddress:'Адрес назначения',fromFloor:'С этажа или уровня',toFloor:'На этаж или уровень',workDetailsNote:'Эти поля необязательны. Опишите работу в поле описания.',yardWork:'Помощь во дворе или саду',vehicleHelp:'Помощь с автомобилем или замена колеса' },
  ar: { home:'الرئيسية',browse:'تصفح المساعدة',plans:'العضوية',login:'دخول',join:'انضم إلى 50Shekel',title:'المساعدة الصغيرة تصنع فرقاً كبيراً.',intro:'اعثر على مساعدة قريبة أو اعرض مهاراتك ووقتك. تواصل مباشرة عبر الهاتف.',post:'أضف طلباً أو عرضاً',how:'كيف يعمل',how1:'أضف طلباً أو عرضاً',how2:'تواصل مباشرة عبر الهاتف',how3:'ادفع لمقدم الخدمة مقابل العمل',latest:'مساعدة قريبة',search:'بحث',searchHint:'ابحث بالمدينة أو المهارة أو الوصف',all:'الكل',requests:'طلبات',offers:'عروض',request:'طلب',offer:'عرض',from:'من',until:'حتى',details:'سجّل الدخول لعرض معلومات الاتصال',weekly:'أسبوعي',monthly:'شهري',yearly:'سنوي',choose:'اختر الخطة',username:'اسم الدخول',password:'كلمة المرور',phone:'هاتف للتواصل',role:'أريد',customer:'طلب المساعدة',provider:'تقديم المساعدة',both:'كلاهما',register:'إنشاء حساب',price:'السعر المبدئي (₪)',city:'المدينة',region:'المنطقة',helpType:'نوع المساعدة',description:'الوصف',publish:'حفظ الإعلان',cancel:'إلغاء',needPhone:'يجب على العملاء إدخال رقم هاتف حقيقي.',membershipNote:'سيُتاح الدفع الإلكتروني لاحقاً. يدفع ثمن العمل لمقدم الخدمة.',connect:'أشخاص محليون · اتصال مباشر',empty:'لا توجد إعلانات.',page:'صفحة',demo:'معاينة',logout:'خروج',invalidPhone:'رقم الهاتف ليس بصيغة إسرائيلية صحيحة. أدخل 050-123-4567 أو +972-50-123-4567.',invalidPassword:'يجب أن تتكون كلمة المرور من 10 أحرف على الأقل، وتتضمن حرفاً كبيراً وحرفاً صغيراً ورقماً.',usernameTaken:'اسم الدخول مستخدم بالفعل. اختر اسماً آخر.',registrationError:'تحقق من اسم الدخول وكلمة المرور ورقم الهاتف ثم أعد المحاولة.',authError:'تعذر إكمال العملية. تحقق من بياناتك وحاول مجدداً.',selectRegion:'اختر منطقة واحدة على الأقل.',selectCity:'اختر مدينة من القائمة.',edit:'تعديل',saveChanges:'حفظ التغييرات',workCategory:'نوع المساعدة',computerRepair:'إصلاح مشكلة في الحاسوب',petCare:'المساعدة في رعاية الحيوانات',lessons:'دروس أو تعلم اللغات',dogWalking:'تمشية الكلاب',furniture:'تركيب الأثاث أو تفكيكه',removeItems:'إخراج الأثاث أو الأجهزة القديمة',transport:'رحلة أو نقل بين عنوانين',other:'أخرى — اشرحها أدناه',itemName:'اسم العنصر أو نوعه',itemSize:'حجم العنصر أو أبعاده',fromTime:'من الساعة',toTime:'حتى الساعة',invalidDateTimeRange:'يجب أن يكون تاريخ ووقت البداية قبل تاريخ ووقت النهاية.',fromAddress:'عنوان الانطلاق',toAddress:'عنوان الوصول',fromFloor:'من الطابق أو المستوى',toFloor:'إلى الطابق أو المستوى',workDetailsNote:'هذه التفاصيل اختيارية. اشرح العمل في حقل الوصف.',yardWork:'المساعدة في الفناء أو الحديقة',vehicleHelp:'مساعدة السيارة أو تغيير عجلة' },
};
// Words for the per-field search and sort toolbar
const LIST_WORDS: Record<Language, Partial<Record<CopyKey, string>>> = {
  he: { listingType:'סוג', dates:'תאריכים', activeOn:'פעיל בתאריך', minPrice:'מחיר מ־', maxPrice:'מחיר עד', clearFilters:'ניקוי סינון', sortHint:'מיון', newest:'החדשים ביותר', filterBy:'סינון ומיון לפי שדה', any:'הכול', membersOnly:'כתובת וטלפון למנויים בלבד', status:'סטטוס', statusWaiting:'ממתין לבעל מקצוע', statusPaused:'מושהה', statusFinished:'הסתיים', allCities:'כל הערים', citySearchHint:'חיפוש עיר', clearSelection:'ניקוי בחירה', selected:'נבחרו', priceTooLow:'מחיר בקשה מתחיל מ־₪50.', saveError:'לא ניתן לשמור. בדקו את השדות ונסו שוב.', priceFrom:'החל מ־' },
  en: { listingType:'Type', dates:'Dates', activeOn:'Active on', minPrice:'Price from', maxPrice:'Price to', clearFilters:'Clear filters', sortHint:'Sort', newest:'Newest', filterBy:'Filter and sort by field', any:'Any', membersOnly:'Address and phone for members only', status:'Status', statusWaiting:'Waiting for a pro', statusPaused:'Paused', statusFinished:'Finished', allCities:'All cities', citySearchHint:'Find a city', clearSelection:'Clear selection', selected:'selected', priceTooLow:'Help requests start at ₪50.', saveError:'Could not save. Check the fields and try again.', priceFrom:'From' },
  ru: { listingType:'Тип', dates:'Даты', activeOn:'Активно на дату', minPrice:'Цена от', maxPrice:'Цена до', clearFilters:'Сбросить фильтры', sortHint:'Сортировка', newest:'Новые', filterBy:'Фильтр и сортировка по полю', any:'Все', membersOnly:'Адрес и телефон только для подписчиков', status:'Статус', statusWaiting:'Ждёт мастера', statusPaused:'На паузе', statusFinished:'Завершено', allCities:'Все города', citySearchHint:'Найти город', clearSelection:'Снять выбор', selected:'выбрано', priceTooLow:'Цена запроса — от ₪50.', saveError:'Не удалось сохранить. Проверьте поля и попробуйте снова.', priceFrom:'от' },
  ar: { listingType:'النوع', dates:'التواريخ', activeOn:'نشط في تاريخ', minPrice:'السعر من', maxPrice:'السعر حتى', clearFilters:'مسح الفلاتر', sortHint:'ترتيب', newest:'الأحدث', filterBy:'تصفية وترتيب حسب الحقل', any:'الكل', membersOnly:'العنوان والهاتف للأعضاء فقط', status:'الحالة', statusWaiting:'بانتظار مختص', statusPaused:'متوقف مؤقتاً', statusFinished:'منتهٍ', allCities:'كل المدن', citySearchHint:'ابحث عن مدينة', clearSelection:'مسح الاختيار', selected:'مختارة', priceTooLow:'يبدأ سعر الطلب من ₪50.', saveError:'تعذّر الحفظ. تحقق من الحقول وحاول مرة أخرى.', priceFrom:'ابتداءً من' }
};
for (const lang of Object.keys(LIST_WORDS) as Language[]) Object.assign(WORDS[lang], LIST_WORDS[lang]);
type LanguageCopy = Record<CopyKey, string>;
/** "TEL AVIV - YAFO" -> "Tel Aviv - Yafo" */
function titleCase(value: string): string { return value.toLocaleLowerCase('en').replace(/(^|[\s\-(])([a-z])/g,(_,gap:string,letter:string)=>gap+letter.toUpperCase()); }

@Component({ selector:'app-root', standalone:true, imports:[FormsModule], templateUrl:'./app.component.html', styleUrls:['./app.component.css','./app-theme.css'] })
export class AppComponent implements OnInit {
  private readonly http = inject(HttpClient);
  language: Language = 'he';
  direction: 'rtl' | 'ltr' = 'rtl';
  private readonly fallback: LanguageCopy = WORDS.en as LanguageCopy;
  copy: Partial<Record<CopyKey, string>> = WORDS.he;
  searchText = '';
  activeKind: 'All' | ListingKind = 'All';
  filters: ListingFilters = { ...EMPTY_FILTERS };
  listingStatus: ListingStatus = 'Waiting';
  readonly statuses: { value: ListingStatus; label: CopyKey }[] = [{ value: 'Waiting', label: 'statusWaiting' }, { value: 'Paused', label: 'statusPaused' }, { value: 'Finished', label: 'statusFinished' }];
  sortField: SortField = 'newest';
  sortDir: 'asc' | 'desc' = 'desc';
  private filterTimer?: ReturnType<typeof setTimeout>;
  citySearch = '';
  private cityOptionsKey = '';
  private cityOptionsCache: IsraeliLocality[] = [];
  authOpen = false;
  registerMode = true;
  listingOpen = false;
  authError = '';
  listingError = '';
  isLoading = false;
  currentUser?: AuthResult;
  page = 1;
  totalCount = 0;
  loginName = '';
  password = '';
  phoneNumber = '';
  accountRole: AccountRole = 'Both';
  listingKind: ListingKind = 'Request';
  city = '';
  region = '';
  selectedRegions: string[] = [];
  cities: IsraeliLocality[] = [];
  readonly regionOptions = [
    { code: 'jerusalem', value: 'ירושלים', he: 'מחוז ירושלים', en: 'Jerusalem District', ru: 'Иерусалимский округ', ar: 'منطقة القدس' },
    { code: 'north', value: 'צפון', he: 'מחוז הצפון', en: 'Northern District', ru: 'Северный округ', ar: 'المنطقة الشمالية' },
    { code: 'haifa', value: 'חיפה', he: 'מחוז חיפה', en: 'Haifa District', ru: 'Хайфский округ', ar: 'منطقة حيفا' },
    { code: 'central', value: 'מרכז', he: 'מחוז המרכז', en: 'Central District', ru: 'Центральный округ', ar: 'المنطقة الوسطى' },
    { code: 'tel-aviv', value: 'תל אביב', he: 'מחוז תל אביב', en: 'Tel Aviv District', ru: 'Тель-Авивский округ', ar: 'منطقة تل أبيب' },
    { code: 'south', value: 'דרום', he: 'מחוז הדרום', en: 'Southern District', ru: 'Южный округ', ar: 'المنطقة الجنوبية' }
  ];
  helpType = '';
  description = '';
  startingPrice = 50;
  contactPhone = '';
  editingListingId?: number;
  fromDate = '';
  toDate = '';
  hasCar = false;
  carType = '';
  profession = '';
  hasDiploma?: boolean;
  experienceYears?: number;
  street = '';
  homeNumber = '';
  entranceCode = '';
  floor?: number;
  hasElevator?: boolean;
  fitsInElevator?: boolean;
  selectedWorkCategory = 'computer_repair';
  private legacyHelpType = false;
  workDetails: ListingWorkDetails = {};
  readonly itemSuggestions: Record<Language, string[]> = {
    he: ['ספה', 'ארון בגדים', 'מיטה', 'שולחן אוכל', 'מקרר', 'מכונת כביסה', 'מייבש כביסה', 'מדיח כלים', 'תנור', 'כיריים', 'מיקרוגל'],
    en: ['Sofa', 'Wardrobe', 'Bed', 'Dining table', 'Refrigerator', 'Washing machine', 'Clothes dryer', 'Dishwasher', 'Oven', 'Cooktop', 'Microwave'],
    ru: ['Диван', 'Шкаф', 'Кровать', 'Обеденный стол', 'Холодильник', 'Стиральная машина', 'Сушильная машина', 'Посудомоечная машина', 'Духовка', 'Плита', 'Микроволновая печь'],
    ar: ['أريكة', 'خزانة ملابس', 'سرير', 'طاولة طعام', 'ثلاجة', 'غسالة', 'مجفف ملابس', 'غسالة صحون', 'فرن', 'موقد', 'ميكروويف']
  };
  readonly workCategories: { code: string; label: CopyKey }[] = [
    { code: 'computer_repair', label: 'computerRepair' }, { code: 'pet_care', label: 'petCare' },
    { code: 'lessons', label: 'lessons' }, { code: 'dog_walking', label: 'dogWalking' },
    { code: 'furniture', label: 'furniture' }, { code: 'remove_items', label: 'removeItems' },
    { code: 'yard_work', label: 'yardWork' }, { code: 'transport', label: 'transport' },
    { code: 'vehicle_help', label: 'vehicleHelp' }, { code: 'other', label: 'other' }
  ];
  listings: Listing[] = [];
  private readonly samples: Listing[] = [
    {id:1,kind:'Request',city:'ירושלים',region:'ירושלים והסביבה',helpType:'תיקונים בבית',description:'עזרה בתליית מדפים וסידור קטן בבית, בשעות אחר הצהריים.',fromDate:'2026-11-25',toDate:'2026-12-10',startingPriceShekels:80,demo:true},
    {id:2,kind:'Offer',city:'תל אביב',region:'גוש דן',helpType:'חשמל ותאורה',description:'חשמלאי עם ניסיון זמין להחלפת גופי תאורה ותיקונים קטנים.',profession:'חשמלאי',demo:true},
    {id:3,kind:'Request',city:'חיפה',region:'צפון',helpType:'הובלה קטנה',description:'עזרה בהעברת שולחן וכמה ארגזים בתוך השכונה.',startingPriceShekels:120,demo:true},
    {id:4,kind:'Offer',city:'באר שבע',region:'דרום',helpType:'צביעה',description:'צובע מנוסה לעבודות קטנות ותיקוני קיר.',profession:'צבעי',demo:true}
  ];
  ngOnInit(): void { this.loadListings(); this.http.get<IsraeliLocality[]>('/israel-localities.json').subscribe({next:cities=>this.cities=cities,error:()=>undefined}); this.http.get<AuthResult>(`${API}/auth/me`,{withCredentials:true}).subscribe({next:user=>this.currentUser=user,error:()=>undefined}); }
  t(key: CopyKey): string { return this.copy[key] ?? WORDS.en[key] ?? key; }
  setLanguage(language: Language): void { this.language=language; this.copy=WORDS[language]; this.direction=language==='he'||language==='ar'?'rtl':'ltr'; document.documentElement.lang=language; document.documentElement.dir=this.direction; }
  toggleRegion(region: string, checked: boolean): void { this.selectedRegions=checked?[...new Set([...this.selectedRegions,region])]:this.selectedRegions.filter(value=>value!==region); }
  isListedCity(value: string): boolean { return !!this.findLocality(value); }
  /** A city by its Hebrew or English name (any letter case) */
  findLocality(value: string): IsraeliLocality|undefined { const name=value.trim(), upper=name.toUpperCase(); return name?this.cities.find(item=>item.he===name||item.en.toUpperCase()===upper):undefined; }
  /** City name for the page language: Hebrew for Hebrew and Arabic, English for English and Russian */
  cityLabel(value: string): string { const city=this.findLocality(value); return city?this.cityName(city):value; }
  /** Saved region list ("מרכז, חיפה") in the page language */
  regionsLabel(value: string): string { return value.split(',').map(part=>part.trim()).filter(Boolean).map(part=>this.regionLabel(part)).join(', '); }
  get showItemDetails(): boolean { return ['computer_repair','pet_care','dog_walking','furniture','remove_items','vehicle_help'].includes(this.selectedWorkCategory); }
  get showFloorRange(): boolean { return ['furniture','remove_items','transport'].includes(this.selectedWorkCategory); }
  get showAddressRange(): boolean { return ['remove_items','transport'].includes(this.selectedWorkCategory); }
  get showSingleAddress(): boolean { return this.selectedWorkCategory==='vehicle_help'; }
  helpTypeLabel(item: Listing): string { const label=this.workCategories.find(category=>category.code===item.workCategory)?.label; return label?this.t(label):item.helpType; }
  selectKind(kind:'All'|ListingKind):void { this.activeKind=kind; this.page=1; this.loadListings(); }
  search():void { this.page=1; this.loadListings(); }
  /** Wait for typing to pause, then reload from page 1 */
  filterChanged(delay=350):void { clearTimeout(this.filterTimer); this.filterTimer=setTimeout(()=>{this.page=1;this.loadListings();},delay); }
  get hasFilters():boolean { const f=this.filters; return !!(f.status||f.category||f.cities.length||f.region||f.description.trim()||f.date||f.minPrice!=null||f.maxPrice!=null); }
  clearFilters():void { this.filters={...EMPTY_FILTERS}; this.sortField='newest'; this.sortDir='desc'; this.filterChanged(0); }
  toggleSort(field:SortField):void { if(this.sortField===field&&field!=='newest'){this.sortDir=this.sortDir==='asc'?'desc':'asc';}else{this.sortField=field;this.sortDir=field==='newest'?'desc':'asc';} this.page=1; this.loadListings(); }
  sortIcon(field:SortField):string { return this.sortField!==field?'↕':this.sortDir==='asc'?'↑':'↓'; }
  statusLabel(item:Listing):string { return this.t(this.statuses.find(s=>s.value===(item.status??'Waiting'))!.label); }
  cityName(city:IsraeliLocality):string { return this.language==='en'||this.language==='ru'?titleCase(city.en):city.he; }
  /** Cities in the chosen region (all cities when no region), picked ones first, then by name */
  get filterCityOptions():IsraeliLocality[] {
    const key=[this.cities.length,this.filters.region,this.citySearch,this.language,this.filters.cities.join(',')].join('|');
    if(key===this.cityOptionsKey) return this.cityOptionsCache;
    const term=this.citySearch.trim().toLocaleLowerCase(), picked=new Set(this.filters.cities);
    this.cityOptionsCache=this.cities.filter(city=>picked.has(city.code)||((!this.filters.region||city.region===this.filters.region)&&(!term||city.he.includes(term)||city.en.toLocaleLowerCase().includes(term))))
      .sort((a,b)=>Number(picked.has(b.code))-Number(picked.has(a.code))||this.cityName(a).localeCompare(this.cityName(b),this.language));
    this.cityOptionsKey=key; return this.cityOptionsCache;
  }
  get selectedCitiesLabel():string {
    const names=this.filters.cities.map(code=>this.cities.find(city=>city.code===code)).filter((city):city is IsraeliLocality=>!!city).map(city=>this.cityName(city));
    if(names.length===0) return this.t('allCities');
    return names.length<=2?names.join(', '):`${names.slice(0,2).join(', ')} +${names.length-2}`;
  }
  toggleFilterCity(code:string,checked:boolean):void { this.filters={...this.filters,cities:checked?[...new Set([...this.filters.cities,code])]:this.filters.cities.filter(value=>value!==code)}; this.filterChanged(0); }
  clearFilterCities():void { this.filters={...this.filters,cities:[]}; this.filterChanged(0); }
  /** A new region keeps only the picked cities that are in it */
  regionChanged():void { const region=this.filters.region; if(region) this.filters={...this.filters,cities:this.filters.cities.filter(code=>this.cities.find(city=>city.code===code)?.region===region)}; this.filterChanged(0); }
  /** Names (Hebrew and English) of the picked cities, as listings may store either */
  private selectedCityNames():string[] { return this.filters.cities.flatMap(code=>{const city=this.cities.find(item=>item.code===code); return city?[city.he,city.en]:[];}); }
  @HostListener('document:click',['$event'])
  closeCityPicker(event:Event):void { document.querySelectorAll('details.city-picker[open]').forEach(picker=>{if(!picker.contains(event.target as Node)) picker.removeAttribute('open');}); }
  regionLabel(value:string):string { const option=this.regionOptions.find(o=>o.value===value); return option?option[this.language]:value; }
  /** Same filters and sort as the API, used for the preview cards when the API has no data */
  private filterAndSortLocal(items:Listing[]):Listing[] {
    const term=this.searchText.trim().toLocaleLowerCase(), f=this.filters;
    const has=(value:string|undefined,filter:string)=>!filter.trim()||(value??'').toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase());
    const result=items.filter(item=>(this.activeKind==='All'||item.kind===this.activeKind)
      &&(!term||`${item.city} ${item.region} ${item.helpType} ${item.description} ${item.profession??''}`.toLocaleLowerCase().includes(term))
      &&(!f.status||(item.status??'Waiting')===f.status)&&(!f.cities.length||this.selectedCityNames().includes(item.city))&&has(item.region,f.region)&&has(item.description,f.description)&&(!f.category||item.workCategory===f.category)
      &&(!f.date||((!item.fromDate||item.fromDate<=f.date)&&(!item.toDate||item.toDate>=f.date)))
      &&(f.minPrice==null||(item.startingPriceShekels!=null&&item.startingPriceShekels>=f.minPrice))
      &&(f.maxPrice==null||(item.startingPriceShekels!=null&&item.startingPriceShekels<=f.maxPrice)));
    if(this.sortField==='newest') return result;
    const key=(item:Listing):string|number|undefined=>({status:item.status??'Waiting',kind:item.kind,category:this.helpTypeLabel(item),city:item.city,region:item.region,description:item.description,date:item.fromDate,price:item.startingPriceShekels} as Record<string,string|number|undefined>)[this.sortField];
    const sign=this.sortDir==='asc'?1:-1;
    return [...result].sort((a,b)=>{const x=key(a),y=key(b); if(x==null||x==='') return y==null||y===''?0:1; if(y==null||y==='') return -1; return sign*(typeof x==='number'&&typeof y==='number'?x-y:String(x).localeCompare(String(y),this.language));});
  }
  loadListings():void {
    this.isLoading=true; const params:Record<string,string|string[]>={page:String(this.page)};
    if(this.searchText.trim()) params['search']=this.searchText.trim(); if(this.activeKind!=='All') params['kind']=this.activeKind;
    const f=this.filters; if(f.status) params['status']=f.status; if(f.category) params['workCategory']=f.category; if(f.cities.length) params['cities']=this.selectedCityNames(); if(f.region) params['region']=f.region; if(f.description.trim()) params['description']=f.description.trim(); if(f.date) params['date']=f.date; if(f.minPrice!=null) params['minPrice']=String(f.minPrice); if(f.maxPrice!=null) params['maxPrice']=String(f.maxPrice);
    if(this.sortField!=='newest'){params['sort']=this.sortField;params['dir']=this.sortDir;}
    this.http.get<PagedListings>(`${API}/listings`,{params,withCredentials:true}).subscribe({next:r=>{if(r.items.length===0&&this.page===1&&this.activeKind==='All'&&!this.searchText.trim()&&!this.hasFilters){this.listings=this.filterAndSortLocal(this.samples);this.totalCount=this.samples.length;}else{this.listings=r.items;this.totalCount=r.totalCount;}this.isLoading=false;},error:()=>{this.listings=this.filterAndSortLocal(this.samples);this.totalCount=this.listings.length;this.isLoading=false;}});
  }
  openAuth(register:boolean):void {this.registerMode=register;this.authOpen=true;this.authError='';}
  get hasInvalidDateTimeRange(): boolean {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) return true;
    const sameOrUnspecifiedDate = !this.fromDate || !this.toDate || this.fromDate === this.toDate;
    return sameOrUnspecifiedDate && !!this.workDetails.fromTime && !!this.workDetails.toTime
      && this.workDetails.fromTime >= this.workDetails.toTime;
  }
  openListingEditor(item?:Listing):void {
    this.listingError=''; this.editingListingId=item?.canEdit?item.id:undefined;
    this.listingKind=item?.kind??'Request'; this.city=item?.city??''; this.region=item?.region??'';
    this.selectedRegions=item?.region.split(',').map(value=>value.trim()).filter(value=>this.regionOptions.some(option=>option.value===value))??[];
    this.helpType=item?.helpType??''; this.description=item?.description??''; this.startingPrice=item?.startingPriceShekels??50;
    this.contactPhone=item?.phoneNumber??'';this.listingStatus=item?.status??'Waiting'; this.fromDate=item?.fromDate??''; this.toDate=item?.toDate??'';
    this.hasCar=item?.hasCar??false; this.carType=item?.carType??''; this.profession=item?.profession??'';
    this.hasDiploma=item?.hasDiploma; this.experienceYears=item?.experienceYears; this.street=item?.street??'';
    this.homeNumber=item?.homeNumber??''; this.entranceCode=item?.entranceCode??''; this.floor=item?.floor;
    this.hasElevator=item?.hasElevator; this.fitsInElevator=item?.fitsInElevator;
    this.selectedWorkCategory=item?.workCategory??(item?'other':'computer_repair'); this.workDetails={...(item?.workDetails??{})};
    this.legacyHelpType=item?.workCategory==null;
    if(item){const locality=this.cities.find(city=>city.he===item.city||city.en===item.city); if(locality)this.city=this.cityName(locality);}
    this.listingOpen=true;
  }
  private isValidIsraeliPhoneNumber(value: string): boolean {
    const input = value.trim();
    if (!/^\+?[0-9\s()-]+$/.test(input) || (input.startsWith('+') && !input.startsWith('+972')) || input.slice(1).includes('+')) return false;
    const digits = input.replace(/\D/g, '');
    if (digits.startsWith('0')) return (digits.length === 9 || digits.length === 10) && /[2-9]/.test(digits[1] ?? '');
    return digits.startsWith('972') && (digits.length === 11 || digits.length === 12) && /[2-9]/.test(digits[3] ?? '');
  }
  private validationKeys(error: unknown): string[] {
    if (!(error instanceof HttpErrorResponse)) return [];
    const payload: unknown = error.error;
    if (typeof payload !== 'object' || payload === null || !('errors' in payload)) return [];
    const fields = payload.errors;
    return typeof fields === 'object' && fields !== null ? Object.keys(fields) : [];
  }
  private authenticationError(error: unknown): string {
    const keys = this.validationKeys(error).map(key => key.toLowerCase());
    if (keys.some(key => key.includes('phone'))) return this.t('invalidPhone');
    if (keys.some(key => key.includes('password'))) return this.t('invalidPassword');
    if (keys.some(key => key.includes('username') || key.includes('loginname'))) return this.t('usernameTaken');
    if (error instanceof HttpErrorResponse && error.status === 400) return this.t('registrationError');
    return this.t('authError');
  }  authenticate():void {
    this.authError='';
    if (this.registerMode && this.accountRole !== 'Provider' && !this.isValidIsraeliPhoneNumber(this.phoneNumber)) { this.authError = this.t('invalidPhone'); return; }
    const url=this.registerMode?'register':'login';
    const body=this.registerMode?{loginName:this.loginName,password:this.password,role:this.accountRole,phoneNumber:this.phoneNumber||null}:{loginName:this.loginName,password:this.password};
    this.http.post<AuthResult>(`${API}/auth/${url}`,body,{withCredentials:true}).subscribe({next:user=>{this.currentUser=user;this.authOpen=false;},error:(error:unknown)=>{this.authError=this.authenticationError(error);}});
  }
  logout():void {this.http.post(`${API}/auth/logout`,{},{withCredentials:true}).subscribe({next:()=>this.currentUser=undefined,error:()=>this.currentUser=undefined});}
  submitListing():void {
    this.listingError='';
    if (!this.isListedCity(this.city)) { this.listingError=this.t('selectCity'); return; }
    if (!this.selectedRegions.length) { this.listingError=this.t('selectRegion'); return; }
    if (this.hasInvalidDateTimeRange) { this.listingError=this.t('invalidDateTimeRange'); return; }
    if (this.contactPhone.trim() && !this.isValidIsraeliPhoneNumber(this.contactPhone)) { this.listingError=this.t('invalidPhone'); return; }
    const body={kind:this.listingKind,status:this.listingStatus,city:this.findLocality(this.city)?.he??this.city.trim(),region:this.selectedRegions.join(', '),helpType:this.selectedWorkCategory==='other'&&this.legacyHelpType?this.helpType:this.selectedWorkCategory,description:this.description,workCategory:this.selectedWorkCategory,workDetails:{...this.workDetails,fromTime:this.workDetails.fromTime||null,toTime:this.workDetails.toTime||null},fromDate:this.fromDate||null,toDate:this.toDate||null,startingPriceShekels:this.listingKind==='Request'?this.startingPrice:null,hasCar:this.hasCar,carType:this.carType||null,profession:this.profession||null,hasDiploma:this.hasDiploma??null,experienceYears:this.experienceYears??null,street:this.street||null,homeNumber:this.homeNumber||null,entranceCode:this.entranceCode||null,floor:this.floor??null,hasElevator:this.hasElevator??null,fitsInElevator:this.fitsInElevator??null,contactPhone:this.contactPhone.trim()||null};
    const save=this.editingListingId?this.http.put(`${API}/listings/${this.editingListingId}`,body,{withCredentials:true}):this.http.post(`${API}/listings`,body,{withCredentials:true});
    save.subscribe({next:()=>{this.listingOpen=false;this.loadListings();},error:(error:unknown)=>{if(error instanceof HttpErrorResponse&&error.status===401){this.currentUser=undefined;this.openAuth(false);return;}const keys=this.validationKeys(error).map(key=>key.toLowerCase());this.listingError=keys.some(key=>key.includes('datetime'))?this.t('invalidDateTimeRange'):keys.some(key=>key.includes('phone'))?this.t('invalidPhone'):keys.some(key=>key.includes('region'))?this.t('selectRegion'):keys.some(key=>key.includes('city'))?this.t('selectCity'):keys.some(key=>key.includes('price'))?this.t('priceTooLow'):this.t('saveError');}});
  }
  get pageCount():number {return Math.max(1,Math.ceil(this.totalCount/20));}
  get plans():{label:'weekly'|'monthly'|'yearly';price:number}[]{return [{label:'weekly',price:20},{label:'monthly',price:50},{label:'yearly',price:300}];}
  get offersHelp():boolean{return this.currentUser?.role==='Provider'||this.currentUser?.role==='Both';}
  get canViewListingDetails():boolean{return !!this.currentUser?.membershipActive;}
  choosePlan():void {this.openAuth(true);}
  goToPlans():void {document.getElementById('plans')?.scrollIntoView({behavior:'smooth'});}
}











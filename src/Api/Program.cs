using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);
builder.Services.ConfigureHttpJsonOptions(options => options.SerializerOptions.Converters.Add(new JsonStringEnumConverter()));
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=ALEX-PC;Database=50Shekel;Integrated Security=true;TrustServerCertificate=True;";
builder.Services.AddDbContext<AppDbContext>(options => options.UseSqlServer(connectionString));
builder.Services.AddIdentityCore<AppUser>(options =>
{
    options.User.RequireUniqueEmail = false;
    options.Password.RequiredLength = 10;
    options.Password.RequireDigit = true;
    options.Password.RequireLowercase = true;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = true;
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
})
.AddRoles<IdentityRole>()
.AddEntityFrameworkStores<AppDbContext>()
.AddSignInManager();
builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme).AddIdentityCookies();
builder.Services.AddAuthorization(options => options.AddPolicy("PaidMember", policy => policy.RequireAuthenticatedUser().RequireClaim("membership", "active")));
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:4200"];
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("guest-search", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 60, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
    options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(15), QueueLimit = 0 }));
});
builder.Services.AddOpenApi();
var app = builder.Build();
if (app.Environment.IsDevelopment()) app.MapOpenApi();
if (!app.Environment.IsDevelopment()) app.UseHttpsRedirection();
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseCors();
app.UseRateLimiter();
app.UseAuthentication();
app.Use(async (context, next) =>
{
    if (context.User.Identity?.IsAuthenticated == true && context.User.FindFirstValue(ClaimTypes.NameIdentifier) is { } userId)
    {
        var db = context.RequestServices.GetRequiredService<AppDbContext>();
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(candidate => candidate.Id == userId);
        if (context.User.Identity is ClaimsIdentity identity && user is not null)
        {
            identity.AddClaim(new Claim(ClaimTypes.Role, user.AccountRole.ToString()));
            if (user.MembershipExpiresUtc > DateTime.UtcNow) identity.AddClaim(new Claim("membership", "active"));
        }
    }
    await next();
});
app.UseAuthorization();

app.MapGet("/api/plans", () => new[]
{
    new MembershipPlan("weekly", 20, "ILS"),
    new MembershipPlan("monthly", 50, "ILS"),
    new MembershipPlan("yearly", 300, "ILS")
});

app.MapGet("/api/listings", async (AppDbContext db, HttpContext http, int page = 1, string? search = null, string? city = null, string? helpType = null, string? kind = null, string? region = null, string? description = null, string? workCategory = null, DateOnly? date = null, int? minPrice = null, int? maxPrice = null, string? status = null, string[]? cities = null, string? sort = null, string? dir = null) =>
{
    page = Math.Max(1, page);
    var hasMembership = http.User.Identity?.IsAuthenticated == true && http.User.HasClaim("membership", "active");
    IQueryable<HelpListing> query = db.Listings.AsNoTracking().Where(item => item.IsPublished);
    if (!string.IsNullOrWhiteSpace(search))
    {
        var term = search.Trim();
        var hasInteger = int.TryParse(term, out var integerTerm);
        var hasDate = DateOnly.TryParse(term, out var dateTerm);
        var hasKind = Enum.TryParse<ListingKind>(term, true, out var kindTerm);
        var hasBoolean = bool.TryParse(term, out var booleanTerm);
        query = query.Where(item => item.City.Contains(term) || item.HelpType.Contains(term) || item.Description.Contains(term) || item.Region.Contains(term) || (item.WorkCategory != null && item.WorkCategory.Contains(term)) || (item.Profession != null && item.Profession.Contains(term)) || (item.CarType != null && item.CarType.Contains(term)) || (hasInteger && (item.StartingPriceShekels == integerTerm || item.ExperienceYears == integerTerm || item.Floor == integerTerm)) || (hasDate && (item.FromDate == dateTerm || item.ToDate == dateTerm)) || (hasKind && item.Kind == kindTerm) || (hasBoolean && (item.HasCar == booleanTerm || item.HasDiploma == booleanTerm || item.HasElevator == booleanTerm || item.FitsInElevator == booleanTerm))
            // Only paying members can find open jobs by address or phone
            || (hasMembership && item.Status != "Finished" && ((item.Street != null && item.Street.Contains(term)) || (item.HomeNumber != null && item.HomeNumber.Contains(term)) || (item.EntranceCode != null && item.EntranceCode.Contains(term)) || (item.ContactPhone != null && item.ContactPhone.Contains(term)) || (item.WorkDetailsJson != null && item.WorkDetailsJson.Contains(term)) || db.Users.Any(owner => owner.Id == item.OwnerId && owner.PhoneNumber != null && owner.PhoneNumber.Contains(term)))));
    }
    if (!string.IsNullOrWhiteSpace(city)) query = query.Where(item => item.City.Contains(city.Trim()));
    if (!string.IsNullOrWhiteSpace(helpType)) query = query.Where(item => item.HelpType.Contains(helpType.Trim()));
    if (!string.IsNullOrWhiteSpace(kind) && Enum.TryParse<ListingKind>(kind, true, out var parsedKind)) query = query.Where(item => item.Kind == parsedKind);
    // Per-field filters from the listing toolbar
    // Several cities picked in the filter (Hebrew and English names)
    var cityNames = (cities ?? []).Where(name => !string.IsNullOrWhiteSpace(name)).Select(name => name.Trim()).Distinct().Take(400).ToArray();
    if (cityNames.Length > 0) query = query.Where(item => cityNames.Contains(item.City));
    if (!string.IsNullOrWhiteSpace(region)) query = query.Where(item => item.Region.Contains(region.Trim()));
    if (!string.IsNullOrWhiteSpace(description)) query = query.Where(item => item.Description.Contains(description.Trim()));
    if (!string.IsNullOrWhiteSpace(workCategory)) query = query.Where(item => item.WorkCategory == workCategory.Trim());
    if (date is { } day) query = query.Where(item => (item.FromDate == null || item.FromDate <= day) && (item.ToDate == null || item.ToDate >= day));
    if (!string.IsNullOrWhiteSpace(status)) query = query.Where(item => item.Status == status.Trim());
    if (minPrice is { } min) query = query.Where(item => item.StartingPriceShekels >= min);
    if (maxPrice is { } max) query = query.Where(item => item.StartingPriceShekels <= max);
    var total = await query.CountAsync();
    var asc = !string.Equals(dir, "desc", StringComparison.OrdinalIgnoreCase);
    // Empty prices and dates always go last, whichever way the list is sorted
    IOrderedQueryable<HelpListing> ordered = sort?.ToLowerInvariant() switch
    {
        "kind" => asc ? query.OrderBy(item => item.Kind) : query.OrderByDescending(item => item.Kind),
        "category" => asc ? query.OrderBy(item => item.WorkCategory ?? item.HelpType) : query.OrderByDescending(item => item.WorkCategory ?? item.HelpType),
        "status" => asc ? query.OrderBy(item => item.Status) : query.OrderByDescending(item => item.Status),
        "city" => asc ? query.OrderBy(item => item.City) : query.OrderByDescending(item => item.City),
        "region" => asc ? query.OrderBy(item => item.Region) : query.OrderByDescending(item => item.Region),
        "description" => asc ? query.OrderBy(item => item.Description) : query.OrderByDescending(item => item.Description),
        "date" => asc ? query.OrderBy(item => item.FromDate == null).ThenBy(item => item.FromDate) : query.OrderBy(item => item.FromDate == null).ThenByDescending(item => item.FromDate),
        "price" => asc ? query.OrderBy(item => item.StartingPriceShekels == null).ThenBy(item => item.StartingPriceShekels) : query.OrderBy(item => item.StartingPriceShekels == null).ThenByDescending(item => item.StartingPriceShekels),
        _ => asc && sort is not null ? query.OrderBy(item => item.CreatedUtc) : query.OrderByDescending(item => item.CreatedUtc)
    };
    var results = await ordered.ThenByDescending(item => item.Id).Skip((page - 1) * 20).Take(20).ToListAsync();
    var requesterId = http.User.FindFirstValue(ClaimTypes.NameIdentifier);
    var ownerIds = results.Where(item => (hasMembership && item.Status != "Finished") || item.OwnerId == requesterId).Select(item => item.OwnerId).Distinct().ToArray();
    var ownerPhones = ownerIds.Length == 0 ? new Dictionary<string, string?>() : await db.Users.AsNoTracking().Where(user => ownerIds.Contains(user.Id)).ToDictionaryAsync(user => user.Id, user => user.PhoneNumber);
    return Results.Ok(new PagedListings(page, 20, total, results.Select(item =>
    {
        var isOwner = item.OwnerId == requesterId;
        // Finished jobs no longer need contact details; only the owner still sees them
        var includePrivate = isOwner || (hasMembership && item.Status != "Finished");
        return ListingResponse.From(item, includePrivate, ownerPhones.GetValueOrDefault(item.OwnerId), isOwner);
    }).ToList()));
}).RequireRateLimiting("guest-search");

app.MapPost("/api/auth/register", async (RegisterRequest request, UserManager<AppUser> users, SignInManager<AppUser> signIn) =>
{
    var errors = new Dictionary<string, string[]>();
    var loginName = request.LoginName?.Trim();
    if (!IsValidLoginName(loginName)) errors["loginName"] = ["Use 3–32 letters or numbers, dots, underscores, or hyphens."];
    if (string.IsNullOrWhiteSpace(request.Password) || request.Password.Length < 10 || !request.Password.Any(char.IsUpper) || !request.Password.Any(char.IsLower) || !request.Password.Any(char.IsDigit)) errors["password"] = ["Use at least 10 characters, including uppercase and lowercase letters and a number."];
    var needsPhone = request.Role is AccountRole.Customer or AccountRole.Both;
    var normalizedPhone = NormalizeIsraeliPhoneNumber(request.PhoneNumber);
    if (needsPhone && normalizedPhone is null) errors["phoneNumber"] = ["Enter an Israeli phone number in a valid format."];
    if (errors.Count > 0) return Results.ValidationProblem(errors);
    var user = new AppUser { UserName = loginName, AccountRole = request.Role, PhoneNumber = needsPhone ? normalizedPhone : null };
    var created = await users.CreateAsync(user, request.Password);
    if (!created.Succeeded) return Results.ValidationProblem(created.Errors.GroupBy(error => error.Code).ToDictionary(group => group.Key, group => group.Select(error => error.Description).ToArray()));
    await signIn.SignInAsync(user, isPersistent: true);
    return Results.Created("/api/auth/me", new { loginName = user.UserName, role = user.AccountRole.ToString(), membershipActive = false });
}).RequireRateLimiting("login");

app.MapPost("/api/auth/login", async (LoginRequest request, UserManager<AppUser> users, SignInManager<AppUser> signIn) =>
{
    var user = await users.FindByNameAsync(request.LoginName);
    if (user is null) return Results.Unauthorized();
    var result = await signIn.PasswordSignInAsync(user, request.Password, isPersistent: true, lockoutOnFailure: true);
    return result.Succeeded ? Results.Ok(new { loginName = user.UserName, role = user.AccountRole.ToString(), membershipActive = user.MembershipExpiresUtc > DateTime.UtcNow }) : Results.Unauthorized();
}).RequireRateLimiting("login");
app.MapPost("/api/auth/logout", async (SignInManager<AppUser> signIn) => { await signIn.SignOutAsync(); return Results.NoContent(); }).RequireAuthorization();
app.MapGet("/api/auth/me", (ClaimsPrincipal user) => Results.Ok(new { loginName = user.Identity?.Name, role = user.FindFirstValue(ClaimTypes.Role), membershipActive = user.HasClaim("membership", "active") })).RequireAuthorization();

app.MapPost("/api/listings", async (CreateListingRequest request, AppDbContext db, ClaimsPrincipal principal) =>
{
    var normalizedContactPhone = string.IsNullOrWhiteSpace(request.ContactPhone) ? null : NormalizeIsraeliPhoneNumber(request.ContactPhone);
    if (!string.IsNullOrWhiteSpace(request.ContactPhone) && normalizedContactPhone is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["contactPhone"] = ["Enter an Israeli phone number in a valid format."] });
    if (!IsValidRegionList(request.Region)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["region"] = ["Choose one or more valid regions."] });
    if (!IsValidWorkCategory(request.WorkCategory)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["workCategory"] = ["Choose a valid help category."] });
    if (request.Status is not null && !ListingStatuses.All.Contains(request.Status)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Status must be Waiting, Paused, or Finished."] });
    if (!IsValidWorkDetails(request.WorkDetails)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["workDetails"] = ["Check the item, time, address, and floor values."] });
    if (!IsValidDateTimeRange(request.FromDate, request.ToDate, request.WorkDetails)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["dateTimeRange"] = ["The start date and time must be earlier than the end date and time."] });
    if (!Enum.TryParse<ListingKind>(request.Kind, true, out var kind)) return Results.BadRequest("Kind must be Request or Offer.");
    if (kind == ListingKind.Request && (request.StartingPriceShekels is null || request.StartingPriceShekels < 50)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["startingPriceShekels"] = ["Help requests start at ₪50."] });
    var item = new HelpListing
    {
        OwnerId = principal.FindFirstValue(ClaimTypes.NameIdentifier) ?? "",
        Kind = kind, City = request.City.Trim(), Region = request.Region.Trim(), HelpType = request.HelpType.Trim(), Description = request.Description.Trim(),
        WorkCategory = request.WorkCategory, WorkDetailsJson = request.WorkDetails is null ? null : JsonSerializer.Serialize(request.WorkDetails),
        FromDate = request.FromDate, ToDate = request.ToDate, StartingPriceShekels = request.StartingPriceShekels,
        HasCar = request.HasCar, CarType = request.CarType, Profession = request.Profession,
        HasDiploma = request.HasDiploma, ExperienceYears = request.ExperienceYears,
        Street = request.Street, HomeNumber = request.HomeNumber, EntranceCode = request.EntranceCode, Floor = request.Floor,
        HasElevator = request.HasElevator, FitsInElevator = request.FitsInElevator, ContactPhone = normalizedContactPhone,
        Status = request.Status ?? "Waiting", CreatedUtc = DateTime.UtcNow, IsPublished = true
    };
    db.Listings.Add(item);
    await db.SaveChangesAsync();
    return Results.Created($"/api/listings/{item.Id}", new { item.Id });
}).RequireAuthorization();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.EnsureCreatedAsync();
    await db.Database.ExecuteSqlRawAsync("IF COL_LENGTH(N'dbo.Listings', N'WorkCategory') IS NULL ALTER TABLE dbo.Listings ADD WorkCategory nvarchar(40) NULL; IF COL_LENGTH(N'dbo.Listings', N'WorkDetailsJson') IS NULL ALTER TABLE dbo.Listings ADD WorkDetailsJson nvarchar(max) NULL; IF COL_LENGTH(N'dbo.Listings', N'Status') IS NULL ALTER TABLE dbo.Listings ADD Status nvarchar(20) NOT NULL CONSTRAINT DF_Listings_Status DEFAULT N'Waiting';");
}

app.MapFallbackToFile("index.html");

static bool IsValidLoginName(string? value) => value is { Length: >= 3 and <= 32 } && value.All(character => char.IsLetterOrDigit(character) || character is '.' or '_' or '-');

static string? NormalizeIsraeliPhoneNumber(string? value)
{
    if (string.IsNullOrWhiteSpace(value) || value[0] == '+' && !value.StartsWith("+972", StringComparison.Ordinal) || value.Any(character => !char.IsDigit(character) && character is not '+' and not ' ' and not '-' and not '(' and not ')') || value.Skip(1).Contains('+')) return null;
    var digits = new string(value.Where(char.IsDigit).ToArray());
    if (digits.StartsWith('0') && digits.Length is 9 or 10 && digits[1] is >= '2' and <= '9') return digits;
    if (digits.StartsWith("972", StringComparison.Ordinal) && digits.Length is 11 or 12 && digits[3] is >= '2' and <= '9') return $"+{digits}";
    return null;
}

static bool IsValidRegionList(string? value)
{
    string[] allowed = ["ירושלים", "צפון", "חיפה", "מרכז", "תל אביב", "דרום"];
    if (string.IsNullOrWhiteSpace(value)) return false;
    var selected = value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    return selected.Length > 0 && selected.Distinct(StringComparer.Ordinal).Count() == selected.Length && selected.All(allowed.Contains);
}

static bool IsValidWorkCategory(string? value) => value is null or "computer_repair" or "pet_care" or "lessons" or "dog_walking" or "furniture" or "remove_items" or "yard_work" or "transport" or "vehicle_help" or "other";
static bool IsValidWorkDetails(ListingWorkDetails? details)
{
    if (details is null) return true;
    static bool Fits(string? value, int max) => value is null || value.Length <= max;
    static bool IsTime(string? value) => value is null || TimeOnly.TryParseExact(value, "HH:mm", out _);
    return Fits(details.ItemName, 120) && Fits(details.ItemSize, 120) && Fits(details.FromAddress, 200) && Fits(details.ToAddress, 200)
        && IsTime(details.FromTime) && IsTime(details.ToTime)
        && (details.FromFloor is null or >= -5 and <= 200) && (details.ToFloor is null or >= -5 and <= 200);
}
static bool IsValidDateTimeRange(DateOnly? fromDate, DateOnly? toDate, ListingWorkDetails? details)
{
    if (fromDate is { } startDate && toDate is { } endDate)
    {
        if (startDate > endDate) return false;
        if (startDate < endDate) return true;
    }
    if (details?.FromTime is not { } fromTimeValue || details.ToTime is not { } toTimeValue) return true;
    return TimeOnly.TryParseExact(fromTimeValue, "HH:mm", out var fromTime)
        && TimeOnly.TryParseExact(toTimeValue, "HH:mm", out var toTime)
        && fromTime < toTime;
}
app.MapPut("/api/listings/{id:int}", async (int id, CreateListingRequest request, AppDbContext db, ClaimsPrincipal principal) =>
{
    var item = await db.Listings.SingleOrDefaultAsync(listing => listing.Id == id);
    if (item is null) return Results.NotFound();
    if (item.OwnerId != principal.FindFirstValue(ClaimTypes.NameIdentifier)) return Results.Forbid();
    var normalizedContactPhone = string.IsNullOrWhiteSpace(request.ContactPhone) ? null : NormalizeIsraeliPhoneNumber(request.ContactPhone);
    if (!string.IsNullOrWhiteSpace(request.ContactPhone) && normalizedContactPhone is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["contactPhone"] = ["Enter an Israeli phone number in a valid format."] });
    if (!IsValidRegionList(request.Region)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["region"] = ["Choose one or more valid regions."] });
    if (!IsValidWorkCategory(request.WorkCategory)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["workCategory"] = ["Choose a valid help category."] });
    if (request.Status is not null && !ListingStatuses.All.Contains(request.Status)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Status must be Waiting, Paused, or Finished."] });
    if (!IsValidWorkDetails(request.WorkDetails)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["workDetails"] = ["Check the item, time, address, and floor values."] });
    if (!IsValidDateTimeRange(request.FromDate, request.ToDate, request.WorkDetails)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["dateTimeRange"] = ["The start date and time must be earlier than the end date and time."] });
    if (!Enum.TryParse<ListingKind>(request.Kind, true, out var kind)) return Results.BadRequest("Kind must be Request or Offer.");
    if (string.IsNullOrWhiteSpace(request.City) || string.IsNullOrWhiteSpace(request.Region) || string.IsNullOrWhiteSpace(request.HelpType) || string.IsNullOrWhiteSpace(request.Description))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["listing"] = ["City, region, help type, and description are required."] });
    if (kind == ListingKind.Request && (request.StartingPriceShekels is null || request.StartingPriceShekels < 50))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["startingPriceShekels"] = ["Help requests start at ₪50."] });
    item.Kind = kind;
    item.City = request.City.Trim();
    item.Region = request.Region.Trim();
    item.HelpType = request.HelpType.Trim();
    item.Description = request.Description.Trim();
    item.WorkCategory = request.WorkCategory;
    item.WorkDetailsJson = request.WorkDetails is null ? null : JsonSerializer.Serialize(request.WorkDetails);
    item.FromDate = request.FromDate;
    item.ToDate = request.ToDate;
    item.StartingPriceShekels = request.StartingPriceShekels;
    item.HasCar = request.HasCar;
    item.CarType = request.CarType;
    item.Profession = request.Profession;
    item.HasDiploma = request.HasDiploma;
    item.ExperienceYears = request.ExperienceYears;
    item.Street = request.Street;
    item.HomeNumber = request.HomeNumber;
    item.EntranceCode = request.EntranceCode;
    item.Floor = request.Floor;
    item.HasElevator = request.HasElevator;
    item.FitsInElevator = request.FitsInElevator;
    item.ContactPhone = normalizedContactPhone;
    if (request.Status is not null) item.Status = request.Status;
    await db.SaveChangesAsync();
    return Results.NoContent();
}).RequireAuthorization();
app.Run();

public sealed class AppDbContext(DbContextOptions<AppDbContext> options) : IdentityDbContext<AppUser>(options)
{
    public DbSet<HelpListing> Listings => Set<HelpListing>();
    protected override void OnModelCreating(ModelBuilder builder)
    {
        base.OnModelCreating(builder);
        builder.Entity<AppUser>().Property(user => user.AccountRole).HasConversion<string>();
        builder.Entity<HelpListing>().Property(item => item.Kind).HasConversion<string>();
        builder.Entity<HelpListing>().HasIndex(item => new { item.IsPublished, item.CreatedUtc });
    }
}

public sealed class AppUser : IdentityUser
{
    public AccountRole AccountRole { get; set; }
    public DateTime? MembershipExpiresUtc { get; set; }
}

public sealed class HelpListing
{
    public int Id { get; set; }
    [Required] public string OwnerId { get; set; } = "";
    public ListingKind Kind { get; set; }
    [MaxLength(100)] public string City { get; set; } = "";
    [MaxLength(100)] public string Region { get; set; } = "";
    [MaxLength(100)] public string HelpType { get; set; } = "";
    [MaxLength(2000)] public string Description { get; set; } = "";
    [MaxLength(40)] public string? WorkCategory { get; set; }
    public string? WorkDetailsJson { get; set; }
    public DateOnly? FromDate { get; set; }
    public DateOnly? ToDate { get; set; }
    public int? StartingPriceShekels { get; set; }
    public bool HasCar { get; set; }
    [MaxLength(100)] public string? CarType { get; set; }
    [MaxLength(100)] public string? Profession { get; set; }
    public bool? HasDiploma { get; set; }
    public int? ExperienceYears { get; set; }
    [MaxLength(150)] public string? Street { get; set; }
    [MaxLength(30)] public string? HomeNumber { get; set; }
    [MaxLength(100)] public string? EntranceCode { get; set; }
    [MaxLength(40)] public string? ContactPhone { get; set; }
    public int? Floor { get; set; }
    public bool? HasElevator { get; set; }
    public bool? FitsInElevator { get; set; }
    // Job status: Waiting (for a pro), Paused or Finished
    [MaxLength(20)] public string Status { get; set; } = "Waiting";
    public bool IsPublished { get; set; }
    public DateTime CreatedUtc { get; set; }
}

public enum AccountRole { Customer, Provider, Both }
public enum ListingKind { Request, Offer }
public static class ListingStatuses { public static readonly string[] All = ["Waiting", "Paused", "Finished"]; }
public sealed record MembershipPlan(string BillingPeriod, int PriceShekels, string Currency);
public sealed record RegisterRequest(string LoginName, string Password, AccountRole Role, string? PhoneNumber);
public sealed record LoginRequest(string LoginName, string Password);
public sealed record CreateListingRequest(string Kind, string City, string Region, string HelpType, string Description, DateOnly? FromDate, DateOnly? ToDate, int? StartingPriceShekels, bool HasCar, string? CarType, string? Profession, bool? HasDiploma, int? ExperienceYears, string? Street, string? HomeNumber, string? EntranceCode, int? Floor, bool? HasElevator, bool? FitsInElevator, string? ContactPhone, string? WorkCategory = null, ListingWorkDetails? WorkDetails = null, string? Status = null);
public sealed record ListingWorkDetails(string? ItemName, string? ItemSize, string? FromTime, string? ToTime, string? FromAddress, string? ToAddress, int? FromFloor, int? ToFloor);
public sealed record PagedListings(int Page, int PageSize, int TotalCount, IReadOnlyList<ListingResponse> Items);
public sealed record ListingResponse(int Id, string Kind, string City, string Region, string HelpType, string Description, string? WorkCategory, ListingWorkDetails? WorkDetails, DateOnly? FromDate, DateOnly? ToDate, int? StartingPriceShekels, bool HasCar, string? CarType, string? Profession, bool? HasDiploma, int? ExperienceYears, string? PhoneNumber, string? Street, string? HomeNumber, string? EntranceCode, int? Floor, bool? HasElevator, bool? FitsInElevator, bool CanEdit, string Status)
{
    public static ListingResponse From(HelpListing item, bool includePrivate, string? ownerPhone, bool canEdit)
    {
        var details = includePrivate && item.WorkDetailsJson is not null ? JsonSerializer.Deserialize<ListingWorkDetails>(item.WorkDetailsJson) : null;
        return new(item.Id, item.Kind.ToString(), item.City, item.Region, item.HelpType, item.Description, item.WorkCategory, details, item.FromDate, item.ToDate, item.StartingPriceShekels, item.HasCar, item.CarType, item.Profession, item.HasDiploma, item.ExperienceYears, includePrivate ? (item.ContactPhone ?? ownerPhone) : null, includePrivate ? item.Street : null, includePrivate ? item.HomeNumber : null, includePrivate ? item.EntranceCode : null, includePrivate ? item.Floor : null, includePrivate ? item.HasElevator : null, includePrivate ? item.FitsInElevator : null, canEdit, item.Status);
    }
}














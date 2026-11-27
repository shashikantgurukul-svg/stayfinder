import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../public/styles.css";

const categories = [
  ["All", "✦", "All stays"],
  ["Cabins", "⌂", "Cabins"],
  ["Beachfront", "♧", "Beachfront"],
  ["Mountains", "△", "Mountains"],
  ["Amazing pools", "◉", "Amazing pools"],
  ["Desert", "☼", "Desert"],
  ["Lakefront", "⌁", "Lakefront"],
  ["Design", "◇", "Design"]
];

const formatPrice = (price) => new Intl.NumberFormat("en-US").format(price);
const formatCurrency = (price) => `₹${formatPrice(price)}`;
const dateOffset = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};
const formatDate = (date) => {
  const [year, month, day] = String(date).slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

async function apiRequest(url, options = {}, token = "") {
  const headers = { ...options.headers };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body) headers["Content-Type"] = "application/json";
  const response = await fetch(url, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || "The request could not be completed.");
    error.status = response.status;
    throw error;
  }
  return payload;
}

function SearchIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.3 4.3" /></svg>;
}

function FilterIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M7 12h10m-7 5h4" /><circle cx="8" cy="7" r="1.5" /><circle cx="15" cy="12" r="1.5" /></svg>;
}

function MenuIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18" /><circle cx="18" cy="7" r="2" /><circle cx="7" cy="17" r="2" /></svg>;
}

function Brand() {
  return <a className="brand" href="/" aria-label="Stayfinder home">
    <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3.5c-1.6 0-3.1 1-4.1 2.8L4.1 21c-1.4 2.5.1 5.6 3.2 6.4 2 .5 4.2-.3 5.5-2l3.2-4.1 3.2 4.1c1.3 1.7 3.5 2.5 5.5 2 3.1-.8 4.6-3.9 3.2-6.4L20.1 6.3c-1-1.8-2.5-2.8-4.1-2.8Zm0 3.2c.4 0 .8.4 1.2 1.1l7.8 14.3c.5.9 0 1.9-1 2.2-.7.2-1.5-.1-2-.7l-6-7.7-6 7.7c-.5.6-1.3.9-2 .7-1-.3-1.5-1.3-1-2.2l7.8-14.3c.4-.7.8-1.1 1.2-1.1Z" /></svg>
    <span>stayfinder</span>
  </a>;
}

function Dialog({ open, onClose, className = "", children, label }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return <dialog ref={ref} className={className} aria-label={label} onClose={onClose}>{children}</dialog>;
}

function CloseButton({ onClick, label = "Close" }) {
  return <button className="dialog-close" aria-label={label} type="button" onClick={onClick}>×</button>;
}

function BookingsPage() {
  const [token] = useState(() => sessionStorage.getItem("stayfinder-token") || "");
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    setLoading(true);
    setErrorMessage("");
    apiRequest("/api/bookings", {}, token)
      .then((result) => {
        if (active) setBookings(result.bookings);
      })
      .catch((error) => {
        if (active && error.status === 401) {
          sessionStorage.removeItem("stayfinder-token");
          setErrorMessage("Your session expired. Return to Stayfinder and sign in again.");
        } else if (active) {
          setErrorMessage(error.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token, retryCount]);

  return <>
    <header className="site-header bookings-header">
      <Brand />
      <a className="outline-button" href="/">Browse stays</a>
    </header>
    <main className="bookings-page">
      <p className="eyebrow">YOUR ACCOUNT</p>
      <h1>Your bookings</h1>
      <p className="bookings-intro">View the stays you have reserved.</p>
      {!token && <div className="empty-state">
        <h2>Sign in to view your bookings</h2>
        <p>Your reservations are linked to your Stayfinder account.</p>
        <a className="outline-button" href="/">Return to Stayfinder</a>
      </div>}
      {loading && <div className="loading-state">Loading your bookings…</div>}
      {!loading && token && errorMessage && <div className="empty-state">
        <h2>Couldn't load your bookings</h2>
        <p>{errorMessage}</p>
        <button className="outline-button" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button>
      </div>}
      {!loading && token && !errorMessage && bookings.length === 0 && <div className="empty-state">
        <h2>No bookings yet</h2>
        <p>When you reserve a stay, it will appear here.</p>
        <a className="outline-button" href="/">Explore stays</a>
      </div>}
      {!loading && token && !errorMessage && bookings.length > 0 && <ul className="bookings-list">
        {bookings.map((booking) => <li className="booking-card" key={booking.bookingId}>
          <div className="booking-card-main">
            <span className={`booking-status booking-status-${booking.status}`}>{booking.status.replace(/_/g, " ")}</span>
            <h2>{booking.listingTitle}</h2>
            <p>{formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}</p>
            <p>{booking.guests} {booking.guests === 1 ? "guest" : "guests"} · {booking.nights} {booking.nights === 1 ? "night" : "nights"}</p>
            <p className="booking-reference">Booking reference: {booking.bookingId}</p>
          </div>
          <div className="booking-total">
            <strong>{formatCurrency(booking.total)}</strong>
            <span>Total</span>
          </div>
        </li>)}
      </ul>}
    </main>
  </>;
}

function App() {
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [destination, setDestination] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [guests, setGuests] = useState(1);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [draftMin, setDraftMin] = useState("");
  const [draftMax, setDraftMax] = useState("");
  const [draftGuests, setDraftGuests] = useState(1);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [favorites, setFavorites] = useState(new Set());
  const [token, setToken] = useState(() => sessionStorage.getItem("stayfinder-token") || "");
  const [user, setUser] = useState(null);
  const [selectedListing, setSelectedListing] = useState(null);
  const [showFilters, setShowFilters] = useState(false);
  const [showAuth, setShowAuth] = useState(false);
  const [showHostForm, setShowHostForm] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [showNotice, setShowNotice] = useState(false);
  const [notice, setNotice] = useState(null);
  const [pendingBooking, setPendingBooking] = useState(null);
  const [pendingFavoriteId, setPendingFavoriteId] = useState(null);
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);
  const priceError = Boolean(draftMin && draftMax && Number(draftMin) > Number(draftMax));
  const filterCount = Number(Boolean(minPrice || maxPrice)) + Number(guests > 1);
  const resultsTitle = query ? `Stays near ${query}` : category === "All" ? "Places to stay" : `${category} stays`;

  function showToast(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2600);
  }

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    let active = true;
    async function loadUser() {
      if (!token) {
        setUser(null);
        setFavorites(new Set());
        return;
      }
      try {
        const [account, saved] = await Promise.all([
          apiRequest("/api/auth/me", {}, token),
          apiRequest("/api/auth/favorites", {}, token)
        ]);
        if (active) {
          setUser(account.user);
          setFavorites(new Set(saved.favorites));
        }
      } catch (error) {
        if (active && error.status === 401) {
          setToken("");
          sessionStorage.removeItem("stayfinder-token");
        } else if (active) {
          showToast(error.message);
        }
      }
    }
    loadUser();
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    async function loadListings() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams();
      if (query) params.set("q", query);
      if (category !== "All") params.set("category", category);
      if (guests > 1) params.set("guests", String(guests));
      if (minPrice) params.set("minPrice", minPrice);
      if (maxPrice) params.set("maxPrice", maxPrice);
      try {
        const result = await apiRequest(`/api/listings?${params}`, { signal: controller.signal }, token);
        if (active) setListings(result.listings);
      } catch (error) {
        if (active && error.name !== "AbortError") setErrorMessage(error.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadListings();
    return () => {
      active = false;
      controller.abort();
    };
  }, [query, category, guests, minPrice, maxPrice, token, retryCount]);

  function openAuth(mode = "login") {
    setAuthMode(mode);
    setShowAuth(true);
  }

  function openFilters() {
    setDraftMin(minPrice);
    setDraftMax(maxPrice);
    setDraftGuests(guests);
    setShowFilters(true);
  }

  function openNotice(content) {
    setNotice(content);
    setShowNotice(true);
  }

  async function submitHostApplication(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const payload = {
      host: {
        name: formData.get("hostName"),
        email: formData.get("hostEmail"),
        phone: formData.get("hostPhone")
      },
      property: {
        title: formData.get("propertyTitle"),
        address: formData.get("address"),
        city: formData.get("city"),
        country: formData.get("country"),
        category: formData.get("category"),
        nightlyPrice: formData.get("nightlyPrice"),
        guests: formData.get("propertyGuests"),
        beds: formData.get("beds"),
        baths: formData.get("baths"),
        imageUrl: formData.get("imageUrl"),
        description: formData.get("description"),
        amenities: formData.get("amenities")
      }
    };
    try {
      const result = await apiRequest("/api/host-applications", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      setShowHostForm(false);
      form.reset();
      openNotice({
        title: "Your stay is live",
        message: "Your property is now published and visible to guests."
      });
    } catch (error) {
      showToast(error.message);
    }
  }

  async function saveFavorite(id, forceAdd = false) {
    const updated = new Set(favorites);
    if (forceAdd || !updated.has(id)) updated.add(id);
    else updated.delete(id);
    try {
      const result = await apiRequest("/api/auth/favorites", {
        method: "PUT",
        body: JSON.stringify({ favorites: [...updated] })
      }, token);
      setFavorites(new Set(result.favorites));
      showToast(result.favorites.includes(id) ? "Saved to your wishlist" : "Removed from your wishlist");
    } catch (error) {
      showToast(error.message);
    }
  }

  function handleFavorite(id) {
    if (!user) {
      setPendingFavoriteId(id);
      openAuth("login");
      return;
    }
    saveFavorite(id);
  }

  async function handleAuth(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = {
      email: form.elements.email.value,
      password: form.elements.password.value
    };
    if (authMode === "register") body.name = form.elements.name.value;
    try {
      const result = await apiRequest(`/api/auth/${authMode}`, {
        method: "POST",
        body: JSON.stringify(body)
      });
      setToken(result.token);
      sessionStorage.setItem("stayfinder-token", result.token);
      setUser(result.user);
      setShowAuth(false);
      const booking = pendingBooking;
      const favorite = pendingFavoriteId;
      setPendingBooking(null);
      setPendingFavoriteId(null);
      if (booking) await createBooking(booking, result.token, result.user);
      else if (favorite) {
        const updated = new Set(favorites);
        updated.add(favorite);
        const saved = await apiRequest("/api/auth/favorites", {
          method: "PUT",
          body: JSON.stringify({ favorites: [...updated] })
        }, result.token);
        setFavorites(new Set(saved.favorites));
        showToast("Saved to your wishlist");
      }
      else showToast(`Welcome, ${result.user.name}!`);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function createBooking(payload, accessToken = token, account = user) {
    try {
      const result = await apiRequest("/api/bookings", {
        method: "POST",
        body: JSON.stringify(payload)
      }, accessToken);
      if (typeof window.Razorpay !== "function") {
        throw new Error("Razorpay Checkout did not load. Check your connection and try again.");
      }
      const checkout = new window.Razorpay({
        key: result.payment.keyId,
        amount: result.payment.amount,
        currency: result.payment.currency,
        name: "Stayfinder",
        description: result.payment.description,
        order_id: result.payment.orderId,
        prefill: { name: account.name, email: account.email },
        theme: { color: "#e85d66" },
        handler: async (paymentResult) => {
          try {
            const confirmation = await apiRequest("/api/payments/verify", {
              method: "POST",
              body: JSON.stringify(paymentResult)
            }, accessToken);
            if (confirmation.payment.status === "paid") {
              window.location.assign("/bookings");
            }
          } catch (error) {
            showToast(error.message);
          }
        },
        modal: {
          ondismiss: () => showToast("Checkout closed. You can try again; pending orders expire automatically.")
        }
      });
      checkout.on("payment.failed", (paymentError) => {
        showToast(paymentError.error?.description || "Payment failed. Please try again.");
      });
      checkout.open();
    } catch (error) {
      showToast(error.message);
    }
  }

  function handleBooking(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = {
      listingId: selectedListing.listingId,
      checkIn: form.elements.checkIn.value,
      checkOut: form.elements.checkOut.value,
      guests: Number(form.elements.guests.value)
    };
    if (payload.checkOut <= payload.checkIn) {
      showToast("Check-out needs to be after check-in.");
      return;
    }
    setSelectedListing(null);
    if (!user) {
      setPendingBooking(payload);
      openAuth("login");
      return;
    }
    createBooking(payload);
  }

  function showBookings() {
    window.location.assign("/bookings");
  }

  function signOut() {
    setToken("");
    setUser(null);
    setFavorites(new Set());
    sessionStorage.removeItem("stayfinder-token");
    setShowNotice(false);
    showToast("You have been signed out.");
  }

  function clearSearch() {
    setDestination("");
    setCheckIn("");
    setCheckOut("");
    setQuery("");
    setCategory("All");
    setGuests(1);
    setMinPrice("");
    setMaxPrice("");
  }

  return <>
    <header className="site-header">
      <Brand />
      <nav className="trip-switch" aria-label="Trip type">
        <button className="trip-option is-active" type="button">Stays</button>
        <button className="trip-option muted" type="button" onClick={() => openNotice({ title: "Experiences are coming soon", message: "We’re working on something fun. For now, explore our stays." })}>Experiences <span className="new-label">New</span></button>
      </nav>
      <div className="header-right">
        <button className="host-link" type="button" onClick={() => setShowHostForm(true)}>Become a host</button>
        {user
          ? <button className="profile-button" aria-label={`Account menu for ${user.name}`} type="button" onClick={() => openNotice({ title: `Hello, ${user.name}`, message: user.email, accountActions: true })}>
            <MenuIcon /><span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
          </button>
          : <button className="profile-button sign-in-button" type="button" onClick={() => openAuth("login")}>Sign in</button>}
      </div>
    </header>

    <main>
      <section className="search-wrap" aria-label="Find a stay">
        <form className="search-bar" onSubmit={(event) => {
          event.preventDefault();
          if (checkIn && checkOut && checkOut <= checkIn) return showToast("Check-out needs to be after check-in.");
          setQuery(destination.trim());
        }}>
          <label className="search-field destination-field"><span className="search-label">Where</span><input type="search" placeholder="Search destinations" autoComplete="off" value={destination} onChange={(event) => setDestination(event.target.value)} /></label>
          <label className="search-field date-field"><span className="search-label">Check in</span><input type="date" aria-label="Check-in date" min={dateOffset(0)} value={checkIn} onChange={(event) => setCheckIn(event.target.value)} /></label>
          <label className="search-field date-field"><span className="search-label">Check out</span><input type="date" aria-label="Check-out date" min={checkIn || dateOffset(1)} value={checkOut} onChange={(event) => setCheckOut(event.target.value)} /></label>
          <label className="search-field guest-field"><span className="search-label">Who</span><select aria-label="Number of guests" value={Math.min(guests, 6)} onChange={(event) => setGuests(Number(event.target.value))}><option value="1">Add guests</option>{[2, 3, 4, 5, 6].map((number) => <option key={number} value={number}>{number} guests</option>)}</select></label>
          <button className="search-submit" type="submit" aria-label="Search stays"><SearchIcon /><span>Search</span></button>
        </form>
      </section>

      <section className="category-section" aria-label="Browse by category">
        <div className="category-list">{categories.map(([id, icon, label]) => <button key={id} className={`category${category === id ? " is-selected" : ""}`} type="button" onClick={() => setCategory(id)}><span className="category-icon">{icon}</span><span>{label}</span></button>)}</div>
        <button className="filter-button" type="button" onClick={openFilters}><FilterIcon /><span>Filters</span>{filterCount > 0 && <span className="filter-count">{filterCount}</span>}</button>
      </section>

      <section className="results-section">
        <div className="results-heading"><div><p className="eyebrow">{listings.length} lovely {listings.length === 1 ? "place" : "places"} to explore</p><h1>{resultsTitle}</h1></div><div className="results-note"><span className="sparkle">✦</span> Handpicked stays, just for you</div></div>
        {loading && <div className="loading-state">Finding lovely places to stay…</div>}
        {!loading && errorMessage && <div className="empty-state"><h2>Couldn't load stays</h2><p>{errorMessage}</p><button className="outline-button" type="button" onClick={() => setRetryCount((count) => count + 1)}>Try again</button></div>}
        {!loading && !errorMessage && <div className="listing-grid">
          {listings.map((listing) => {
            const favorite = favorites.has(listing.listingId);
            return <article className="listing-card" key={listing.listingId} tabIndex={0} aria-label={`View ${listing.title}`} onClick={() => setSelectedListing(listing)} onKeyDown={(event) => {
              if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                setSelectedListing(listing);
              }
            }}>
              <div className="listing-image-wrap">
                {listing.imageUrl
                  ? <img className="listing-image" src={listing.imageUrl} alt={listing.title} loading="lazy" />
                  : <div className="listing-image listing-image-placeholder" aria-hidden="true">Photo coming soon</div>}
                {listing.badge && <span className="listing-badge">{listing.badge}</span>}
                <button className={`favorite-button${favorite ? " is-favorite" : ""}`} type="button" aria-label={favorite ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={favorite} onClick={(event) => { event.stopPropagation(); handleFavorite(listing.listingId); }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2L12 21l7.6-7.6 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z" /></svg>
                </button>
              </div>
              <div className="card-copy"><h2 className="card-title">{listing.location}</h2><span className="card-rating"><span>★</span>{listing.rating.toFixed(2)}</span><p className="card-location">{listing.title}</p><p className="card-meta">{listing.guests} guests · {listing.beds} {listing.beds === 1 ? "bed" : "beds"}</p><p className="card-price"><strong>{formatCurrency(listing.price)}</strong> night</p></div>
            </article>;
          })}
        </div>}
        {!loading && !errorMessage && listings.length === 0 && <div className="empty-state"><span className="empty-icon">⌕</span><h2>No stays found just yet</h2><p>Try a different destination or clear your filters.</p><button className="outline-button" type="button" onClick={clearSearch}>Clear filters</button></div>}
      </section>
    </main>

    <footer className="site-footer"><p>© 2026 Stayfinder</p><p>Made for finding your somewhere.</p><button type="button" onClick={() => openNotice({ title: "A microservices demo", message: "Stayfinder uses separate authentication, listings, bookings, and payments services backed by MongoDB. Checkout runs through Razorpay test mode; use test credentials only." })}>About this demo</button></footer>

    <Dialog open={Boolean(selectedListing)} onClose={() => setSelectedListing(null)} className="detail-dialog" label="Stay details">
      {selectedListing && <>
        <CloseButton onClick={() => setSelectedListing(null)} label="Close details" />
        {selectedListing.imageUrl
          ? <img className="detail-cover" src={selectedListing.imageUrl} alt={selectedListing.title} />
          : <div className="detail-cover detail-cover-placeholder" aria-hidden="true" />}
        <div className="detail-body">
          <p className="detail-kicker">{selectedListing.badge || "A lovely place to stay"} · ★ {selectedListing.rating.toFixed(2)} ({selectedListing.reviews} reviews)</p>
          <h2>{selectedListing.title}</h2>
          <p className="detail-subtitle">{selectedListing.location} · {selectedListing.guests} guests · {selectedListing.beds} beds · {selectedListing.baths} bath</p>
          <p className="detail-description">{selectedListing.description}</p>
          <ul className="amenity-list">{selectedListing.amenities.map((amenity) => <li key={amenity}>{amenity}</li>)}</ul>
          <div className="booking-panel">
            <div className="booking-summary"><div><strong>{formatCurrency(selectedListing.price)}</strong> <span>night</span></div><span>★ {selectedListing.rating.toFixed(2)}</span></div>
            <form className="booking-form" onSubmit={handleBooking}>
              <label>Check in<input name="checkIn" type="date" min={dateOffset(0)} defaultValue={checkIn || dateOffset(14)} required /></label>
              <label>Check out<input name="checkOut" type="date" min={dateOffset(1)} defaultValue={checkOut || dateOffset(17)} required /></label>
              <label>Guests<select name="guests" defaultValue="1">{Array.from({ length: selectedListing.guests }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label>
              <button className="primary-button booking-submit" type="submit">Reserve</button>
            </form>
            <p className="booking-footnote">Secure checkout powered by Razorpay test mode</p>
          </div>
        </div>
      </>}
    </Dialog>

    <Dialog open={showFilters} onClose={() => setShowFilters(false)} className="filter-dialog" label="Filters">
      <div className="dialog-heading"><CloseButton onClick={() => setShowFilters(false)} label="Close filters" /><h2>Filters</h2></div>
      <form className="filter-form" onSubmit={(event) => {
        event.preventDefault();
        if (priceError) return showToast("Minimum price can't be higher than maximum.");
        setMinPrice(draftMin);
        setMaxPrice(draftMax);
        setGuests(draftGuests);
        setShowFilters(false);
      }}>
        <fieldset><legend>Price range <span>per night</span></legend><div className="price-inputs">
          <label><span>Minimum</span><span className="price-control">₹<input type="number" min="0" placeholder="0" value={draftMin} onChange={(event) => setDraftMin(event.target.value)} /></span></label>
          <span className="price-dash">—</span>
          <label><span>Maximum</span><span className="price-control">₹<input type="number" min="0" placeholder="No limit" value={draftMax} onChange={(event) => setDraftMax(event.target.value)} /></span></label>
        </div></fieldset>
        <fieldset><legend>Guests</legend><div className="guest-stepper"><span>Number of guests</span><div className="stepper-controls"><button type="button" aria-label="Remove one guest" onClick={() => setDraftGuests((count) => Math.max(1, count - 1))}>−</button><span>{draftGuests}</span><button type="button" aria-label="Add one guest" onClick={() => setDraftGuests((count) => Math.min(16, count + 1))}>+</button></div></div></fieldset>
        <div className="filter-actions"><button className="text-button" type="button" onClick={() => { setDraftMin(""); setDraftMax(""); setDraftGuests(1); setMinPrice(""); setMaxPrice(""); setGuests(1); }}>Clear all</button><button className="primary-button" type="submit">Show stays</button></div>
      </form>
    </Dialog>

    <Dialog open={showHostForm} onClose={() => setShowHostForm(false)} className="host-dialog" label="Host your property">
      <div className="dialog-heading"><CloseButton onClick={() => setShowHostForm(false)} label="Close host application" /><h2>Become a host</h2></div>
      <form className="host-form" onSubmit={submitHostApplication}>
        <p className="host-intro">Share your contact and property details. You can list your property without creating an account; valid submissions are published immediately.</p>
        <fieldset>
          <legend>Your contact details</legend>
          <div className="host-fields">
            <label>Your name<input name="hostName" type="text" maxLength="80" autoComplete="name" required /></label>
            <label>Email address<input name="hostEmail" type="email" maxLength="254" autoComplete="email" required /></label>
            <label>Phone number<input name="hostPhone" type="tel" maxLength="24" autoComplete="tel" required /></label>
          </div>
        </fieldset>
        <fieldset>
          <legend>Property details</legend>
          <div className="host-fields">
            <label>Property name<input name="propertyTitle" type="text" maxLength="100" required /></label>
            <label>Street address<input name="address" type="text" maxLength="200" autoComplete="street-address" required /></label>
            <label>City<input name="city" type="text" maxLength="100" autoComplete="address-level2" required /></label>
            <label>Country<input name="country" type="text" maxLength="100" autoComplete="country-name" required /></label>
            <label>Category<select name="category" defaultValue="Cabins" required>{categories.slice(1).map(([id, , label]) => <option key={id} value={id}>{label}</option>)}</select></label>
            <label>Price per night (₹)<input name="nightlyPrice" type="number" min="500" max="1000000" step="1" required /></label>
            <label>Guests<input name="propertyGuests" type="number" min="1" max="16" step="1" required /></label>
            <label>Beds<input name="beds" type="number" min="1" max="30" step="1" required /></label>
            <label>Bathrooms<input name="baths" type="number" min="1" max="30" step="1" required /></label>
            <label className="host-full-width">Property image URL (optional)<input name="imageUrl" type="url" maxLength="500" placeholder="https://…" /></label>
            <label className="host-full-width">Description<textarea name="description" minLength="30" maxLength="2000" rows="4" required /></label>
            <label className="host-full-width">Amenities, separated by commas<input name="amenities" type="text" maxLength="400" placeholder="Wi-Fi, kitchen, parking" /></label>
          </div>
        </fieldset>
        <button className="primary-button host-submit" type="submit">Submit for review</button>
      </form>
    </Dialog>

    <Dialog open={showAuth} onClose={() => {
      setShowAuth(false);
      if (!token) {
        setPendingBooking(null);
        setPendingFavoriteId(null);
      }
    }} className="auth-dialog" label="Account">
      <CloseButton onClick={() => setShowAuth(false)} label="Close account dialog" />
      <div className="auth-content"><div className="notice-icon">S</div><h2>{authMode === "register" ? "Create your account" : "Welcome to Stayfinder"}</h2><p className="auth-subtitle">{authMode === "register" ? "Join us to book your next stay." : "Sign in to continue to checkout."}</p>
        <form onSubmit={handleAuth}>
          {authMode === "register" && <label>Your name<input name="name" type="text" maxLength="80" autoComplete="name" required /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" required /></label>
          <label>Password<input name="password" type="password" minLength="10" maxLength="72" autoComplete={authMode === "register" ? "new-password" : "current-password"} required /></label>
          <button className="primary-button auth-submit" type="submit">{authMode === "register" ? "Create account" : "Log in"}</button>
        </form>
        <p className="auth-toggle">{authMode === "register" ? "Already have an account?" : "New here?"} <button type="button" onClick={() => setAuthMode((mode) => mode === "login" ? "register" : "login")}>{authMode === "register" ? "Log in" : "Create an account"}</button></p>
      </div>
    </Dialog>

    <Dialog open={showNotice} onClose={() => setShowNotice(false)} className="notice-dialog" label={notice?.title || "Information"}>
      <CloseButton onClick={() => setShowNotice(false)} />
      <div className="notice-content">
        <div className="notice-icon">{notice?.accountActions ? (user?.name.slice(0, 1).toUpperCase() || "S") : "✦"}</div>
        <h2>{notice?.title}</h2><p>{notice?.message}</p>
        {notice?.accountActions && <p><button className="text-button" type="button" onClick={showBookings}>View my bookings</button><br /><button className="text-button" type="button" onClick={signOut}>Sign out</button></p>}
      </div>
    </Dialog>
    <div className={`toast${toast ? " is-visible" : ""}`} role="status" aria-live="polite">{toast}</div>
  </>;
}

const isBookingsPage = window.location.pathname.replace(/\/+$/, "") === "/bookings";
createRoot(document.getElementById("root")).render(isBookingsPage ? <BookingsPage /> : <App />);

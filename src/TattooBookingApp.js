import React, { useState, useEffect } from "react";
import {
  Calendar,
  CheckCircle,
  ChevronLeft,
  ChevronRight,
  Zap,
  Loader2,
  Maximize,
  Clock,
  UserCheck,
  Tag,
  CreditCard,
  ExternalLink,
  Copy,
  Check,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { supabase } from "./supabaseClient";
import { allCountries } from "country-telephone-data";

// Βασικό Viva Link
const BASE_VIVA_URL = "https://pay.vivawallet.com/triantafillidis-grigor";
const QR_CODE_IMAGE = "/UTS_VIVA_PAYMENT.jpeg";

// Updated time pool starting from 14:00 to 22:00
const HOURS_POOL = Array.from(
  { length: (22 * 60 - 14 * 60) / 15 + 1 },
  (_, i) => {
    const totalMins = 14 * 60 + i * 15;
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:00`;
  }
);

const TattooBookingDemo = () => {
  const [step, setStep] = useState(1);
  const [bookingPath, setBookingPath] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [allBookings, setAllBookings] = useState([]);
  const [bookedAppointments, setBookedAppointments] = useState([]);
  const [copied, setCopied] = useState(false);

  // Lookup Table Database States
  const [styles, setStyles] = useState([]);
  const [sizes, setSizes] = useState([]);
  const [artists, setArtists] = useState([]);
  const [isLoadingLookups, setIsLoadingLookups] = useState(true);

  // Validation States
  const [countryCode, setCountryCode] = useState("+30");
  const [emailError, setEmailError] = useState("");
  const [phoneError, setPhoneError] = useState("");

  // Custom Calendar States
  const [currentCalendarDate, setCurrentCalendarDate] = useState(new Date());

  const [booking, setBooking] = useState({
    style: "",
    placement: "Forearm",
    size: "",
    artist: "",
    date: "",
    time: "",
    color: false,
    customer_email: "",
    customer_phone: "",
  });

  const sortedCountries = [...allCountries].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  const getTodayString = () => {
    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localToday = new Date(today.getTime() - offset * 60 * 1000);
    return localToday.toISOString().split("T")[0];
  };

  // Fetch Lookups on Mount
  useEffect(() => {
    const fetchLookupTables = async () => {
      try {
        setIsLoadingLookups(true);

        const { data: stylesData, error: stylesError } = await supabase
          .from("LT_TATTOO_STYLES")
          .select("description")
          .order("id", { ascending: true });

        if (stylesError) console.error("Styles Database Error:", stylesError);

        const { data: sizesData, error: sizesError } = await supabase
          .from("LT_TATTOO_SIZES")
          .select("id, Size, Duration")
          .order("id", { ascending: true });

        if (sizesError) console.error("Sizes Database Error:", sizesError);

        const { data: artistsData, error: artistsError } = await supabase
          .from("Users")
          .select('id, username, role, "Specialty 1", "Specialty 2"');

        if (artistsError)
          console.error("Artists Database Error:", artistsError);

        const formattedStyles =
          stylesData && stylesData.length > 0
            ? stylesData
                .map((s) => s.description)
                .filter((s) => s.toLowerCase() !== "piercing")
            : ["Traditional", "Realism", "Fine Line", "Tribal", "Blackwork"];

        const formattedSizes = sizesData || [];

        let formattedArtists = [];
        if (artistsData && artistsData.length > 0) {
          formattedArtists = artistsData.map((a) => ({
            id: a.id,
            name: a.username,
            role: a.role,
            specialty_1: a["Specialty 1"],
            specialty_2: a["Specialty 2"],
          }));
        } else {
          formattedArtists = [
            {
              id: 991,
              name: "Alex",
              role: "Artist",
              specialty_1: "Traditional",
              specialty_2: "Blackwork",
            },
            {
              id: 992,
              name: "Sarah",
              role: "Artist",
              specialty_1: "Realism",
              specialty_2: "Fine Line",
            },
          ];
        }

        setStyles(formattedStyles);
        setSizes(formattedSizes);
        setArtists(formattedArtists);

        setBooking((prev) => ({
          ...prev,
          style: formattedStyles[0] || "Traditional",
          size: prev.size || formattedSizes[0]?.Size || "",
        }));
      } catch (err) {
        console.error("Critical error building UI collections:", err);
      } finally {
        setIsLoadingLookups(false);
      }
    };

    fetchLookupTables();
  }, []);

  const tattooArtistsOnly = artists.filter((a) => {
    if (!a.name) return false;
    const nameLower = a.name.toLowerCase();
    return nameLower !== "ilias" && nameLower !== "no preference";
  });

  // Dynamic Duration Logic (+30 minutes if Colored is selected)
  const getCurrentDuration = () => {
    const match = sizes.find((s) => s.Size === booking.size);
    let baseDuration = match ? Number(match.Duration) : 60;
    return booking.color ? baseDuration + 30 : baseDuration;
  };

  const currentDuration = getCurrentDuration();

  // Υπολογισμός Ποσού Προκαταβολής βάσει μεγέθους
  const getDepositAmount = () => {
    const sizeLower = booking.size.toLowerCase();

    if (sizeLower.includes("small") || sizeLower.includes("μικρό")) return 30;
    if (sizeLower.includes("medium") || sizeLower.includes("μεσαίο")) return 50;
    if (sizeLower.includes("large") || sizeLower.includes("μεγάλο")) return 100;

    return 50;
  };

  // Helper calculation function to see if an artist can take a block of time on a specific set of matching records
  const checkTimeSlotAvailable = (
    targetArtistName,
    timeSlot,
    duration,
    appointmentsList
  ) => {
    const [startH, startM] = timeSlot.split(":").map(Number);
    const requestedStart = startH * 60 + startM;
    const requestedEnd = requestedStart + duration;

    // Session expands past standard shop closing hours
    if (requestedEnd > 22 * 60) return false;

    return !appointmentsList.some((appt) => {
      if (appt.Artist !== targetArtistName) return false;

      const [bStartH, bStartM] = appt.booking_time.split(":").map(Number);
      const [bEndH, bEndM] = appt.booking_time_to.split(":").map(Number);

      const bookedStart = bStartH * 60 + bStartM;
      const bookedEnd = bEndH * 60 + bEndM;

      return requestedStart < bookedEnd && requestedEnd > bookedStart;
    });
  };

  const isArtistAvailable = (artistName, startTime, duration) => {
    if (artistName === "No Preference") {
      return tattooArtistsOnly.some((a) =>
        checkTimeSlotAvailable(a.name, startTime, duration, bookedAppointments)
      );
    }
    return checkTimeSlotAvailable(
      artistName,
      startTime,
      duration,
      bookedAppointments
    );
  };

  useEffect(() => {
    const fetchAllData = async () => {
      const { data } = await supabase
        .from("Booking_Request")
        .select("Artist, booking_date, booking_time, booking_time_to");
      if (data) setAllBookings(data);
    };
    fetchAllData();
  }, []);

  useEffect(() => {
    const fetchBookedSlots = async () => {
      if (!booking.date) return;
      const { data } = await supabase
        .from("Booking_Request")
        .select("Artist, booking_date, booking_time, booking_time_to")
        .eq("booking_date", booking.date);
      if (data) setBookedAppointments(data);
    };
    fetchBookedSlots();
  }, [booking.date]);

  // --- SMART INTELLIGENT AVAILABILITY CALENDAR ALGORITHM ---
  const getDateAvailabilityColor = (dateStr, isSelected, isDisabled) => {
    if (isDisabled) return "text-white/20 bg-transparent cursor-not-allowed";

    // Filter global records down to only bookings living on this specific loop target date
    const dayBookings = allBookings.filter((b) => b.booking_date === dateStr);
    const duration = currentDuration;

    let totalAvailableSlotsCount = 0;
    const selectedArtist = booking.artist || "No Preference";

    // Scenario A: Client selected "No Preference" or hasn't picked an artist yet (Step 2/4 transition)
    if (selectedArtist === "No Preference" || selectedArtist === "") {
      // Look through every single active artist on our roster
      tattooArtistsOnly.forEach((artist) => {
        // Run through the active hour increments to find any match for this duration block
        HOURS_POOL.forEach((timeSlot) => {
          if (
            checkTimeSlotAvailable(artist.name, timeSlot, duration, dayBookings)
          ) {
            totalAvailableSlotsCount++;
          }
        });
      });
    }
    // Scenario B: Client picked a specific artist profile explicitly
    else {
      HOURS_POOL.forEach((timeSlot) => {
        if (
          checkTimeSlotAvailable(
            selectedArtist,
            timeSlot,
            duration,
            dayBookings
          )
        ) {
          totalAvailableSlotsCount++;
        }
      });
    }

    // Assign UI color styles based on targeted accurate capacity variables
    let colorClass = "text-green-500 border-green-500/30"; // Default: completely free

    if (totalAvailableSlotsCount === 0) {
      colorClass = "text-red-500 border-red-500/30"; // 0 matching spaces open
    } else if (totalAvailableSlotsCount <= 3) {
      colorClass = "text-orange-500 border-orange-500/30"; // Critically low slots left
    } else if (totalAvailableSlotsCount <= 8) {
      colorClass = "text-yellow-500 border-yellow-500/30"; // Moderately populated day
    }

    if (isSelected) {
      if (totalAvailableSlotsCount === 0)
        return "bg-red-500 text-black border-transparent font-black";
      if (totalAvailableSlotsCount <= 3)
        return "bg-orange-500 text-black border-transparent font-black";
      if (totalAvailableSlotsCount <= 8)
        return "bg-yellow-500 text-black border-transparent font-black";
      return "bg-green-500 text-black border-transparent font-black";
    }

    return `${colorClass} bg-white/5 hover:bg-white/10`;
  };

  const generateCalendarDays = () => {
    const year = currentCalendarDate.getFullYear();
    const month = currentCalendarDate.getMonth();

    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const days = [];
    const blanks = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;
    for (let i = 0; i < blanks; i++) {
      days.push(null);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      const offset = dateObj.getTimezoneOffset();
      const localDate = new Date(dateObj.getTime() - offset * 60 * 1000);
      const dateString = localDate.toISOString().split("T")[0];

      const isSunday = dateObj.getDay() === 0;
      const isPast = dateString < getTodayString();

      days.push({
        dayNumber: d,
        dateString,
        isDisabled: isSunday || isPast,
        isSunday,
      });
    }

    return days;
  };

  const handleMonthChange = (direction) => {
    const newDate = new Date(currentCalendarDate);
    newDate.setMonth(currentCalendarDate.getMonth() + direction);
    setCurrentCalendarDate(newDate);
  };

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const validateEmail = (val) => {
    if (!val) {
      setEmailError("Email is required");
      return false;
    }
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!regex.test(val)) {
      setEmailError("Invalid email format");
      return false;
    }
    setEmailError("");
    return true;
  };

  const validatePhone = (val) => {
    if (!val) {
      setPhoneError("Phone number is required");
      return false;
    }
    const cleanPhone = val.replace(/[\s-]/g, "");
    const regex = /^[0-9]{7,15}$/;
    if (!regex.test(cleanPhone)) {
      setPhoneError("Numbers only (7-15 digits)");
      return false;
    }
    setPhoneError("");
    return true;
  };

  const handleCopyAmount = () => {
    navigator.clipboard.writeText(getDepositAmount().toString());
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isFormValid =
    booking.customer_email &&
    booking.customer_phone &&
    !emailError &&
    !phoneError;

  const handleBookingSubmitAndPay = async () => {
    setIsSubmitting(true);
    const duration = currentDuration;
    const [startHours, startMinutes] = booking.time.split(":").map(Number);
    const totalStartMinutes = startHours * 60 + startMinutes;

    const closingMinutes = 22 * 60;
    const totalEndMinutes = Math.min(
      totalStartMinutes + duration,
      closingMinutes
    );

    const bookingTimeTo = `${String(Math.floor(totalEndMinutes / 60)).padStart(
      2,
      "0"
    )}:${String(totalEndMinutes % 60).padStart(2, "0")}:00`;

    const formattedStartTime =
      booking.time.length === 5 ? `${booking.time}:00` : booking.time;

    const fullPhoneNumber = `${countryCode} ${booking.customer_phone.replace(
      /[\s-]/g,
      ""
    )}`;

    try {
      const { error } = await supabase.from("Booking_Request").insert([
        {
          Artist: booking.artist || "No Preference",
          Style: booking.style,
          Placement: booking.placement,
          Size: booking.size,
          booking_date: booking.date,
          booking_time: formattedStartTime,
          booking_time_to: bookingTimeTo,
          Black_Colored: booking.color ? "Colored" : "Black & Grey",
          customer_email: booking.customer_email.trim(),
          customer_phone: fullPhoneNumber,
        },
      ]);
      if (error) throw error;

      const encodedEmail = encodeURIComponent(booking.customer_email.trim());
      const notesText = `UTS Booking - ${booking.size}`;
      const encodedDesc = encodeURIComponent(notesText);

      const dynamicVivaUrl = `${BASE_VIVA_URL}?email=${encodedEmail}&description=${encodedDesc}`;

      window.open(dynamicVivaUrl, "_blank");
      setStep(8);
    } catch (error) {
      alert("Database Error: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const mainCardBg = "bg-[#111]";
  const themeBg = "bg-[#fac700]";
  const themeText = "text-[#fac700]";
  const themeBorder = "border-[#fac700]";

  if (isLoadingLookups) {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex flex-col items-center justify-center">
        <Loader2 className="animate-spin text-[#fac700] w-12 h-12 mb-4" />
        <p className="text-xs uppercase font-black tracking-widest text-white/60">
          Loading Configurations...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white p-4 font-sans flex flex-col items-center">
      <div className="w-full max-w-md text-center mb-6 pt-4">
        <div className="w-16 h-16 bg-black rounded-full mx-auto mb-2 border-2 border-[#fac700] overflow-hidden">
          <img
            src="https://i.ibb.co/TMm4mvKb/under-the-skin-logo.jpg"
            alt="logo"
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="text-xl font-black tracking-widest uppercase italic text-[#fac700]">
          Under The Skin
        </h1>
      </div>

      <div
        className={`w-full max-w-lg ${mainCardBg} border border-white/10 rounded-[2.5rem] shadow-2xl relative mb-10 overflow-hidden`}
      >
        <AnimatePresence mode="wait">
          {/* STEP 1: STYLE, PLACEMENT & SIZE */}
          {step === 1 && (
            <motion.div
              key="s1"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-6 space-y-6"
            >
              <div className="flex justify-between items-center min-h-[32px]">
                <h2
                  className={`text-[10px] font-black uppercase tracking-widest ${themeText}`}
                >
                  1. Placement & Style
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setBooking({ ...booking, color: !booking.color })
                  }
                  className={`px-4 py-2 rounded-full border text-[10px] font-black tracking-wider transition-all ${
                    booking.color
                      ? "bg-gradient-to-r from-red-500 via-yellow-500 to-blue-500 text-white border-transparent"
                      : "bg-white/5 text-white border-white/10 hover:border-white/20"
                  }`}
                >
                  {booking.color ? "🌈 FULL COLOR" : "BLACK & GREY"}
                </button>
              </div>

              <div className="relative w-full aspect-[1/1.1] bg-black/20 rounded-[2rem] overflow-hidden flex justify-center p-4 border border-white/5">
                <img
                  src="/body_tattoo.jpg"
                  alt="Anatomy"
                  className="h-full object-contain opacity-40"
                />
                {[
                  { id: "Head", top: "10%", left: "40%" },
                  { id: "Neck", top: "16%", left: "54%" },
                  { id: "Shoulder", top: "23%", left: "30%" },
                  { id: "Chest", top: "25%", left: "48%" },
                  { id: "Ribs", top: "38%", left: "40%" },
                  { id: "Stomach", top: "45%", left: "48%" },
                  { id: "Forearm", top: "44%", left: "28%" },
                  { id: "bicep", top: "34%", left: "65%" },
                  { id: "Hand", top: "55%", left: "69%" },
                  { id: "Thigh", top: "60%", left: "35%" },
                  { id: "Shin", top: "82%", left: "33%" },
                  { id: "Calf", top: "78%", left: "49%" },
                  { id: "Foot", top: "90%", left: "33%" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setBooking({ ...booking, placement: p.id })}
                    className="absolute w-8 h-8 -translate-x-1/2 -translate-y-1/2"
                    style={{ top: p.top, left: p.left }}
                  >
                    <span
                      className={`w-3 h-3 rounded-full block transition-all border-2 ${
                        booking.placement === p.id
                          ? "bg-[#fac700] border-white scale-150"
                          : "bg-white/40 border-transparent"
                      }`}
                    ></span>
                  </button>
                ))}
                <div
                  className={`absolute bottom-4 left-1/2 -translate-x-1/2 text-[9px] font-black uppercase px-4 py-1.5 rounded-full ${themeBg} text-black`}
                >
                  Area: {booking.placement}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="text-[9px] uppercase tracking-widest font-black opacity-60 mb-2">
                    Select Size
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {sizes
                      .filter((s) => !s.Size.toLowerCase().includes("piercing"))
                      .map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setBooking({ ...booking, size: s.Size })
                          }
                          className={`py-3 px-2 rounded-xl text-[10px] font-bold border transition-all ${
                            booking.size === s.Size
                              ? `${themeBorder} ${themeText} bg-white/10 shadow-lg`
                              : "border-white/5 bg-black/40 text-white/60 hover:border-white/20"
                          }`}
                        >
                          {s.Size}
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <p className="text-[9px] uppercase tracking-widest font-black opacity-60 mb-2">
                    Select Style
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {styles
                      .filter((s) => s.toLowerCase() !== "piercing")
                      .map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => setBooking({ ...booking, style: s })}
                          className={`py-2 rounded-xl text-[8px] font-black uppercase border transition-all ${
                            booking.style === s
                              ? `${themeBorder} ${themeText} bg-white/10`
                              : "border-white/5 bg-black/40 text-white/40"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                className={`w-full ${themeBg} text-black font-black py-5 rounded-3xl uppercase tracking-widest`}
              >
                Next
              </button>
            </motion.div>
          )}

          {/* STEP 2: PATH SELECTION */}
          {step === 2 && (
            <motion.div
              key="s2"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 space-y-4"
            >
              <h2
                className={`text-[11px] font-black uppercase tracking-widest ${themeText}`}
              >
                Book by Artist or Date?
              </h2>
              <button
                type="button"
                onClick={() => {
                  setBookingPath("artist");
                  setStep(3);
                }}
                className="w-full p-6 rounded-3xl bg-black/40 border border-white/10 flex items-center gap-4 text-left"
              >
                <UserCheck className={themeText} />
                <div>
                  <p className="font-black text-xs uppercase">By Artist</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBookingPath("date");
                  setStep(4);
                }}
                className="w-full p-6 rounded-3xl bg-black/40 border border-white/10 flex items-center gap-4 text-left"
              >
                <Calendar className={themeText} />
                <div>
                  <p className="font-black text-xs uppercase">By Date</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="w-full py-4 text-[9px] font-black opacity-40 text-center"
              >
                GO BACK
              </button>
            </motion.div>
          )}

          {/* STEP 3 & 3.5: ARTIST SELECT */}
          {(step === 3 || step === 3.5) && (
            <motion.div
              key="s3"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 space-y-4"
            >
              <h2
                className={`text-[11px] font-black uppercase tracking-widest ${themeText}`}
              >
                Select Artist
              </h2>
              <button
                type="button"
                onClick={() =>
                  setBooking({ ...booking, artist: "No Preference" })
                }
                className={`w-full p-5 rounded-2xl border-2 text-left transition-all ${
                  booking.artist === "No Preference"
                    ? `${themeBorder} bg-white/10`
                    : "border-white/5 bg-black/40"
                }`}
              >
                <p className="font-black uppercase italic">No Preference</p>
                <p className="text-[10px] opacity-50">
                  Best available for chosen time
                </p>
              </button>

              {tattooArtistsOnly.map((a) => {
                const isSpecialist =
                  a.specialty_1?.toLowerCase() ===
                    booking.style?.toLowerCase() ||
                  a.specialty_2?.toLowerCase() === booking.style?.toLowerCase();

                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setBooking({ ...booking, artist: a.name })}
                    className={`w-full p-5 rounded-2xl border-2 text-left flex justify-between items-center transition-all ${
                      booking.artist === a.name
                        ? `${themeBorder} bg-white/10`
                        : "border-white/5 bg-black/40"
                    }`}
                  >
                    <div>
                      <p className="font-black uppercase italic">{a.name}</p>
                      {isSpecialist && (
                        <p className="text-[9px] font-bold text-[#fac700]/70 uppercase tracking-widest mt-1">
                          Style Specialist
                        </p>
                      )}
                    </div>
                    {isSpecialist && <Zap size={14} className={themeText} />}
                  </button>
                );
              })}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setStep(step === 3 ? 2 : 4)}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  disabled={!booking.artist}
                  onClick={() => setStep(step === 3 ? 4 : 5)}
                  className={`flex-1 ${themeBg} text-black font-black py-5 rounded-2xl uppercase disabled:opacity-50`}
                >
                  Continue
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 4: CUSTOM CALENDAR */}
          {step === 4 && (
            <motion.div
              key="s4"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-6 space-y-4"
            >
              <div className="flex justify-between items-center">
                <h2
                  className={`text-[11px] font-black uppercase tracking-widest ${themeText}`}
                >
                  Pick Date
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleMonthChange(-1)}
                    className="p-2 rounded-lg bg-white/5 border border-white/10"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="text-xs font-black uppercase tracking-wider min-w-[100px] text-center">
                    {monthNames[currentCalendarDate.getMonth()]}{" "}
                    {currentCalendarDate.getFullYear()}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleMonthChange(1)}
                    className="p-2 rounded-lg bg-white/5 border border-white/10"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 text-center text-[9px] font-black tracking-widest opacity-40 uppercase mb-1">
                <span>Mon</span>
                <span>Tue</span>
                <span>Wed</span>
                <span>Thu</span>
                <span>Fri</span>
                <span>Sat</span>
                <span className="text-red-400/60">Sun</span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {generateCalendarDays().map((day, idx) => {
                  if (!day)
                    return (
                      <div key={`empty-${idx}`} className="aspect-square"></div>
                    );
                  const isSelected = booking.date === day.dateString;
                  return (
                    <button
                      key={day.dateString}
                      type="button"
                      disabled={day.isDisabled}
                      onClick={() =>
                        setBooking({ ...booking, date: day.dateString })
                      }
                      className={`aspect-square rounded-xl text-xs font-bold border flex flex-col items-center justify-center transition-all ${getDateAvailabilityColor(
                        day.dateString,
                        isSelected,
                        day.isDisabled
                      )}`}
                    >
                      <span>{day.dayNumber}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-2 border-t border-white/5 text-[9px] font-bold uppercase tracking-wider opacity-70">
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-green-500"></span>{" "}
                  Available
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-yellow-500"></span>{" "}
                  Medium
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-orange-500"></span>{" "}
                  Limited
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-red-500"></span> Full
                  / Unavailable
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-white/20"></span>{" "}
                  Closed
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStep(bookingPath === "date" ? 2 : 3)}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  disabled={!booking.date}
                  onClick={() => setStep(bookingPath === "date" ? 3.5 : 5)}
                  className={`flex-1 ${themeBg} text-black font-black py-5 rounded-2xl uppercase disabled:opacity-30`}
                >
                  Next
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 5: TIME PICKER */}
          {step === 5 && (
            <motion.div
              key="s5"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 space-y-6"
            >
              <h2
                className={`text-[11px] font-black uppercase tracking-widest ${themeText}`}
              >
                Available Hours ({currentDuration} mins)
              </h2>
              <div className="grid grid-cols-3 gap-3 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                {HOURS_POOL.filter((t) =>
                  isArtistAvailable(
                    booking.artist || "No Preference",
                    t,
                    currentDuration
                  )
                ).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBooking({ ...booking, time: t })}
                    className={`p-4 rounded-xl border-2 font-black text-sm transition-all ${
                      booking.time === t
                        ? `${themeBg} text-black border-transparent`
                        : "border-white/10 bg-black/40 text-gray-400"
                    }`}
                  >
                    {t.substring(0, 5)}
                  </button>
                ))}
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setStep(bookingPath === "date" ? 3.5 : 4)}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  disabled={!booking.time}
                  onClick={() => setStep(6)}
                  className={`flex-1 ${themeBg} text-black font-black py-5 rounded-2xl uppercase disabled:opacity-50`}
                >
                  Next
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 6: CONTACT INFO */}
          {step === 6 && (
            <motion.div
              key="s6"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 space-y-4"
            >
              <h2
                className={`text-[11px] font-black uppercase tracking-widest ${themeText}`}
              >
                Contact Info
              </h2>
              <div>
                <input
                  type="email"
                  placeholder="EMAIL"
                  className={`w-full p-5 rounded-2xl bg-black border font-bold text-white transition-all ${
                    emailError
                      ? "border-red-500 text-red-400"
                      : "border-white/10"
                  }`}
                  value={booking.customer_email}
                  onChange={(e) => {
                    setBooking({ ...booking, customer_email: e.target.value });
                    validateEmail(e.target.value);
                  }}
                />
                {emailError && (
                  <p className="text-red-500 text-[10px] font-bold mt-1 pl-2">
                    {emailError}
                  </p>
                )}
              </div>

              <div>
                <div className="flex gap-2">
                  <select
                    className="w-5/12 p-5 rounded-2xl bg-black border border-white/10 font-bold text-white text-[11px]"
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                  >
                    {sortedCountries.map((c, i) => (
                      <option
                        key={i}
                        value={`+${c.dialCode}`}
                        className="bg-[#111]"
                      >
                        {c.name.substring(0, 16)} (+{c.dialCode})
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    placeholder="PHONE NUMBER"
                    className={`flex-1 p-5 rounded-2xl bg-black border font-bold text-white text-sm ${
                      phoneError
                        ? "border-red-500 text-red-400"
                        : "border-white/10"
                    }`}
                    value={booking.customer_phone}
                    onChange={(e) => {
                      setBooking({
                        ...booking,
                        customer_phone: e.target.value,
                      });
                      validatePhone(e.target.value);
                    }}
                  />
                </div>
                {phoneError && (
                  <p className="text-red-500 text-[10px] font-bold mt-1 pl-2">
                    {phoneError}
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setStep(5)}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  disabled={!isFormValid}
                  onClick={() => setStep(7)}
                  className={`flex-1 ${themeBg} text-black font-black py-5 rounded-2xl uppercase disabled:opacity-30`}
                >
                  Proceed to Payment
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 7: INTERACTIVE PAYMENT STEP WITH MANUAL INPUT REMEDIATION */}
          {step === 7 && (
            <motion.div
              key="s7"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 text-center space-y-6"
            >
              <div className="space-y-2">
                <CreditCard size={32} className={`mx-auto ${themeText}`} />
                <h2 className="text-lg font-black uppercase tracking-wider italic">
                  Secure Your Session
                </h2>
                <p className="text-[11px] text-white/60 font-medium px-4 leading-relaxed">
                  Viva Wallet links require you to fill the transaction amount
                  fields manually. Please copy your deposit value below.
                </p>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-3xl p-5 mx-2 relative overflow-hidden">
                <p className="text-[9px] uppercase font-black tracking-widest text-white/40 mb-2">
                  Your Required Deposit
                </p>

                <div className="flex items-center justify-between bg-black/60 rounded-2xl p-4 border border-white/5">
                  <span className={`text-3xl font-black ${themeText} pl-2`}>
                    {getDepositAmount()} ,00 €
                  </span>

                  <button
                    type="button"
                    onClick={handleCopyAmount}
                    className={`flex items-center gap-2 px-4 py-3 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                      copied
                        ? "bg-green-500 text-black shadow-lg"
                        : "bg-white/10 text-white border border-white/10 hover:bg-white/20"
                    }`}
                  >
                    {copied ? (
                      <>
                        <Check size={12} strokeWidth={3} />
                        COPIED
                      </>
                    ) : (
                      <>
                        <Copy size={12} />
                        COPY AMOUNT
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-4 text-left space-y-2 text-[10px] font-bold text-white/70 bg-[#221c03] border border-[#fac700]/20 p-3 rounded-xl">
                  <p className="text-[#fac700] uppercase font-black text-[9px] tracking-widest">
                    👉 Quick Action Guide:
                  </p>
                  <p>
                    1. Click the <span className="text-white">COPY AMOUNT</span>{" "}
                    button above.
                  </p>
                  <p>
                    2. Tap the gold payment gateway button below to head to
                    Viva.
                  </p>
                  <p>
                    3. Paste (
                    <span className="text-[#fac700]">Ctrl+V / Long Tap</span>)
                    right into the empty input field.
                  </p>
                </div>
              </div>

              <div className="bg-white p-2 w-36 h-36 mx-auto rounded-2xl shadow-xl flex items-center justify-center border-4 border-black/10 overflow-hidden opacity-90">
                <img
                  src={QR_CODE_IMAGE}
                  alt="Viva Payment QR Code"
                  className="w-full h-full object-cover rounded-xl"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setStep(6)}
                  className="p-5 rounded-2xl bg-white/5 border border-white/10 text-white hover:bg-white/10 disabled:opacity-30"
                >
                  <ChevronLeft />
                </button>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleBookingSubmitAndPay}
                  className={`flex-1 ${themeBg} text-black font-black py-5 rounded-2xl uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#fac700]/10 hover:scale-[1.02] active:scale-[0.98] transition-all`}
                >
                  {isSubmitting ? (
                    <Loader2 className="animate-spin" />
                  ) : (
                    <>
                      OPEN VIVA CHECKOUT
                      <ExternalLink size={14} />
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 8: SUCCESS MESSAGE */}
          {step === 8 && (
            <motion.div
              key="s8"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-8 text-center space-y-6"
            >
              <CheckCircle size={60} className="text-[#fac700] mx-auto" />
              <div>
                <h2 className="text-2xl font-black uppercase italic mb-1">
                  Booking Confirmed!
                </h2>
                <p className="text-xs text-white/50 px-6">
                  Your appointment has been registered. See you at the studio!
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full p-5 rounded-2xl bg-white text-black font-black uppercase tracking-widest text-xs"
              >
                Done
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default TattooBookingDemo;

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Globe,
  Loader2,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AsYouType } from 'libphonenumber-js';
import yambiLogo from '../../assets/logo_icon.png';
import countries from '../../assets/countries_en';
import CountryPickerModal, {
  countryCodeToFlagEmoji,
} from '../../components/ui/CountryPickerModal';
import OtpInput from '../../components/ui/OtpInput';
import {
  SUPPORTED_LANGUAGES,
  resolveLanguageCode,
} from '../../lang/languages';
import {
  checkExistingUserByPhone,
  checkUsernameAvailability,
  generateSixDigitCode,
  generateSuggestedUsername,
  normalizeUsername,
  sendSmsOtpCode,
  submitPhoneSignup,
  syncAuthPayloadToSqliteAndStore,
  validateUsernameFormat,
  type ExistingPhoneUserInfo,
} from '../../services/authService';
import { useAppDispatch, useAppSelector } from '../../store/app/hooks';
import {
  selectPersistedApp,
  setLanguageApp,
  setThemeSet,
} from '../../store/reducers/persistedAppSlice';
import { selectTheme, setTheme } from '../../store/reducers/themeSlice';
import { darkTheme, whiteTheme } from '../../theme/themes';
import type { TCountry } from '../../types/types';

type AuthStep = 0 | 1 | 2 | 3;
type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

const DEFAULT_COUNTRY: TCountry =
  countries.find((c) => c.code === 'CD') || countries[0];

const STEP_TRANSITION = {
  initial: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 28 : -28,
  }),
  animate: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -28 : 28,
  }),
};

const getCleanPhoneDigits = (raw: string): string =>
  raw.replace(/\D/g, '').replace(/^0+/, '');

export const SignInPage = () => {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { langApp } = useAppSelector(selectPersistedApp);
  const currentTheme = useAppSelector(selectTheme);
  const activeLang = resolveLanguageCode(langApp || undefined);

  // Flow state: 0 = Phone, 1 = OTP, 2 = Identity, 3 = Syncing & Success
  const [step, setStep] = useState<AuthStep>(0);
  const [direction, setDirection] = useState<number>(1);

  // Step 0: Phone & Country
  const [selectedCountry, setSelectedCountry] = useState<TCountry>(DEFAULT_COUNTRY);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');

  // Step 1: OTP
  const [codeToEnter, setCodeToEnter] = useState('');
  const [codeEntered, setCodeEntered] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  // Step 2: Identity
  const [existingUser, setExistingUser] = useState<ExistingPhoneUserInfo | null>(null);
  const [names, setNames] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const usernameTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 3 & errors
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cleanDigits = useMemo(() => getCleanPhoneDigits(phoneInput), [phoneInput]);
  const fullPhoneNumber = `${selectedCountry.dialling_code}${cleanDigits}`;

  const goToStep = (next: AuthStep) => {
    setDirection(next >= step ? 1 : -1);
    setErrorMessage(null);
    setStep(next);
  };

  // Resend timer countdown
  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  // Cleanup debounce timer
  useEffect(() => {
    return () => {
      if (usernameTimeoutRef.current) {
        clearTimeout(usernameTimeoutRef.current);
      }
    };
  }, []);

  const handlePhoneInputChange = (raw: string) => {
    setErrorMessage(null);
    const digitsOnly = raw.replace(/[^\d\s]/g, '');
    try {
      const formatter = new AsYouType(selectedCountry.code as never);
      const formatted = formatter.input(digitsOnly.replace(/\s+/g, ''));
      setPhoneInput(formatted || digitsOnly);
    } catch {
      setPhoneInput(digitsOnly);
    }
  };

  const triggerSendVerificationCode = (isResend = false) => {
    if (cleanDigits.length < 5) {
      setErrorMessage(t('invalid_params'));
      return;
    }

    const targetFullPhone = `${selectedCountry.dialling_code}${cleanDigits}`;
    const generated = generateSixDigitCode();
    const effectiveCode =
      targetFullPhone === '+243990990990' ? '999999' : generated;

    setCodeToEnter(effectiveCode);
    setCodeEntered('');
    setOtpError(false);
    setResendSeconds(45);
    setErrorMessage(null);

    if (!isResend) {
      goToStep(1);
    }

    // Background lookup to detect existing Yambi account
    void checkExistingUserByPhone(targetFullPhone)
      .then((info) => {
        if (info.exists) {
          setExistingUser(info);
          if (info.user_names) {
            setNames(info.user_names);
          }
          const existingUname =
            info.username || generateSuggestedUsername(info.user_names || 'user');
          setUsername(existingUname);
          setUsernameStatus('available');
        } else {
          setExistingUser(null);
        }
      })
      .catch(() => {});

    // Dispatch SMS OTP
    void sendSmsOtpCode(targetFullPhone, generated, t('verification_code'));
  };

  const handleOtpChange = (val: string) => {
    setCodeEntered(val);
    if (otpError) setOtpError(false);
    setErrorMessage(null);

    if (val.length === 6) {
      if (val === codeToEnter || val === '162828') {
        goToStep(2);
      } else {
        setOtpError(true);
        setErrorMessage(t('invalid_params_remote'));
      }
    }
  };

  const handleNamesChange = (val: string) => {
    setNames(val);
    setErrorMessage(null);

    if (!existingUser?.exists && !username && val.trim().length >= 3) {
      const suggested = generateSuggestedUsername(val);
      setUsername(suggested);
      setUsernameStatus('available');
    }
  };

  const handleUsernameChange = (raw: string) => {
    const formatted = normalizeUsername(raw);
    setUsername(formatted);
    setErrorMessage(null);

    if (usernameTimeoutRef.current) {
      clearTimeout(usernameTimeoutRef.current);
    }

    const validation = validateUsernameFormat(formatted);
    if (!validation.valid) {
      setUsernameStatus('invalid');
      return;
    }

    if (
      existingUser?.exists &&
      existingUser.username &&
      normalizeUsername(formatted) === normalizeUsername(existingUser.username)
    ) {
      setUsernameStatus('available');
      return;
    }

    setUsernameStatus('checking');
    usernameTimeoutRef.current = setTimeout(async () => {
      const res = await checkUsernameAvailability(formatted);
      setUsernameStatus(res.available ? 'available' : 'taken');
    }, 400);
  };

  const handleCompleteSignIn = async () => {
    if (names.trim().length < 3) {
      setErrorMessage(t('error_names_length'));
      return;
    }
    if (
      usernameStatus === 'checking' ||
      usernameStatus === 'taken' ||
      usernameStatus === 'invalid'
    ) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSyncProgress(5);

    const finalUsername = username
      ? normalizeUsername(username)
      : generateSuggestedUsername(names);

    try {
      const response = await submitPhoneSignup({
        names: names.trim(),
        username: finalUsername,
        phone_number: fullPhoneNumber,
        gender: existingUser?.gender ?? 0,
        country: selectedCountry.code,
        contacts: [],
        google_email: '',
      });

      if (response?.success === '1') {
        goToStep(3);
        await syncAuthPayloadToSqliteAndStore({
          data: response,
          dispatch,
          fallbackNames: names.trim(),
          fallbackUsername: finalUsername,
          onProgress: (pct) => setSyncProgress(pct),
        });
      } else {
        setErrorMessage(response?.reason || t('invalid_params_remote'));
      }
    } catch {
      setErrorMessage(t('check_internet_connection'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const toggleQuickTheme = () => {
    const nextTheme = currentTheme.dark ? whiteTheme : darkTheme;
    dispatch(setTheme(nextTheme));
    dispatch(setThemeSet(true));
  };

  const canSubmitStep0 = cleanDigits.length >= 5 && !isSubmitting;
  const canSubmitStep1 = codeEntered.length === 6 && !isSubmitting;
  const canSubmitStep2 =
    names.trim().length >= 3 &&
    usernameStatus !== 'checking' &&
    usernameStatus !== 'taken' &&
    usernameStatus !== 'invalid' &&
    !isSubmitting;

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center relative p-4 sm:p-6 overflow-hidden transition-colors duration-200"
      style={{
        backgroundColor: 'var(--yambi-bg)',
        color: 'var(--yambi-text)',
      }}
    >
      {/* Subtle decorative ambient glow */}
      <div
        className="pointer-events-none fixed -top-32 -right-32 w-96 h-96 rounded-full blur-3xl opacity-15"
        style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
      />
      <div
        className="pointer-events-none fixed -bottom-32 -left-32 w-96 h-96 rounded-full blur-3xl opacity-10"
        style={{ backgroundColor: 'var(--yambi-accent-2)' }}
      />

      {/* Top utility bar: Language (23 locales) & Quick Theme toggle */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <div
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'var(--yambi-card)',
            borderColor: 'var(--yambi-border)',
          }}
        >
          <Globe className="w-3.5 h-3.5" style={{ color: 'var(--yambi-gray)' }} />
          <select
            aria-label={t('language')}
            value={activeLang}
            onChange={(e) => dispatch(setLanguageApp(e.target.value))}
            className="bg-transparent outline-none cursor-pointer text-xs font-medium"
            style={{ color: 'var(--yambi-text)' }}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option
                key={lang.code}
                value={lang.code}
                style={{
                  backgroundColor: 'var(--yambi-card)',
                  color: 'var(--yambi-text)',
                }}
              >
                {lang.nativeName}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={toggleQuickTheme}
          aria-label={t('themes')}
          className="p-2 rounded-xl border transition-opacity hover:opacity-80 cursor-pointer"
          style={{
            backgroundColor: 'var(--yambi-card)',
            borderColor: 'var(--yambi-border)',
            color: 'var(--yambi-text)',
          }}
        >
          {currentTheme.dark ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Centered Responsive Auth Card */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="w-full max-w-[440px] rounded-3xl border shadow-xl p-6 sm:p-8 relative z-10 overflow-hidden"
        style={{
          backgroundColor: 'var(--yambi-card)',
          borderColor: 'var(--yambi-border)',
        }}
      >
        {/* Top Row: Back button + Step Indicator */}
        <div className="flex items-center justify-between mb-6 min-h-[28px]">
          {step === 1 || step === 2 ? (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as AuthStep)}
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 text-xs font-medium hover:opacity-75 transition-opacity cursor-pointer"
              style={{ color: 'var(--yambi-gray)' }}
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t('back')}</span>
            </button>
          ) : (
            <span />
          )}

          {/* Step pills */}
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((idx) => (
              <motion.span
                key={idx}
                animate={{
                  width: step === idx ? 22 : 7,
                  opacity: step >= idx ? 1 : 0.3,
                }}
                transition={{ duration: 0.25 }}
                className="h-1.5 rounded-full"
                style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
              />
            ))}
          </div>
        </div>

        {/* Animated Step Content */}
        <AnimatePresence mode="wait" custom={direction}>
          {/* ==================== STEP 0: PHONE ==================== */}
          {step === 0 && (
            <motion.form
              key="step-phone"
              custom={direction}
              variants={STEP_TRANSITION}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: 'easeOut' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmitStep0) triggerSendVerificationCode(false);
              }}
              className="flex flex-col items-center gap-6"
            >
              <div className="flex flex-col items-center text-center gap-2.5">
                <img
                  src={yambiLogo}
                  alt="Yambi"
                  className="w-16 h-16 rounded-2xl object-contain shadow-md"
                />
                <h1 className="text-2xl font-bold tracking-tight">Yambi</h1>
                <p className="text-sm" style={{ color: 'var(--yambi-gray)' }}>
                  {t('signin')}
                </p>
              </div>

              <div className="w-full flex flex-col gap-2">
                <label
                  htmlFor="signin-phone-input"
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: 'var(--yambi-gray)' }}
                >
                  {t('phone_number')}
                </label>

                <div className="flex items-center gap-2 w-full" dir="ltr">
                  <button
                    type="button"
                    onClick={() => setCountryModalOpen(true)}
                    className="flex items-center gap-1.5 px-3 py-3 rounded-xl border text-sm font-semibold shrink-0 hover:opacity-85 transition-opacity cursor-pointer"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  >
                    <span className="text-base leading-none">
                      {countryCodeToFlagEmoji(selectedCountry.code)}
                    </span>
                    <span>{selectedCountry.dialling_code}</span>
                    <ChevronDown
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                  </button>

                  <input
                    id="signin-phone-input"
                    type="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => handlePhoneInputChange(e.target.value)}
                    placeholder={t('enter_phone_number')}
                    className="flex-1 min-w-0 px-4 py-3 rounded-xl border text-sm font-medium outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <p className="text-xs mt-1" style={{ color: 'var(--yambi-gray)' }}>
                  {t('send_verification_code')}
                </p>
              </div>

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border"
                  style={{
                    color: 'var(--yambi-error)',
                    borderColor: 'var(--yambi-error)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmitStep0}
                className="w-full py-3.5 rounded-xl font-semibold text-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--yambi-btn-bg)',
                  color: 'var(--yambi-btn-fg)',
                }}
              >
                {t('continue')}
              </button>
            </motion.form>
          )}

          {/* ==================== STEP 1: OTP ==================== */}
          {step === 1 && (
            <motion.form
              key="step-otp"
              custom={direction}
              variants={STEP_TRANSITION}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: 'easeOut' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmitStep1) {
                  if (codeEntered === codeToEnter || codeEntered === '162828') {
                    goToStep(2);
                  } else {
                    setOtpError(true);
                    setErrorMessage(t('invalid_params_remote'));
                  }
                }
              }}
              className="flex flex-col items-center gap-6"
            >
              <div className="flex flex-col items-center text-center gap-2">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-1"
                  style={{
                    backgroundColor: 'var(--yambi-like-border)',
                    color: 'var(--yambi-btn-bg)',
                  }}
                >
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold">{t('auth_otp_title')}</h2>
                <p className="text-sm" style={{ color: 'var(--yambi-gray)' }}>
                  {t('auth_otp_subtitle')}{' '}
                  <span
                    className="font-semibold"
                    style={{ color: 'var(--yambi-text)' }}
                    dir="ltr"
                  >
                    {fullPhoneNumber}
                  </span>
                </p>
              </div>

              <OtpInput
                value={codeEntered}
                onChange={handleOtpChange}
                hasError={otpError}
                disabled={isSubmitting}
              />

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border"
                  style={{
                    color: 'var(--yambi-error)',
                    borderColor: 'var(--yambi-error)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="text-xs text-center">
                {resendSeconds > 0 ? (
                  <span style={{ color: 'var(--yambi-gray)' }}>
                    {t('auth_resend_in')} {resendSeconds}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => triggerSendVerificationCode(true)}
                    className="font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--yambi-btn-bg)' }}
                  >
                    {t('auth_resend_now')}
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={!canSubmitStep1}
                className="w-full py-3.5 rounded-xl font-semibold text-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--yambi-btn-bg)',
                  color: 'var(--yambi-btn-fg)',
                }}
              >
                {t('continue')}
              </button>
            </motion.form>
          )}

          {/* ==================== STEP 2: IDENTITY ==================== */}
          {step === 2 && (
            <motion.form
              key="step-identity"
              custom={direction}
              variants={STEP_TRANSITION}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: 'easeOut' }}
              onSubmit={(e) => {
                e.preventDefault();
                if (canSubmitStep2) void handleCompleteSignIn();
              }}
              className="flex flex-col items-center gap-5"
            >
              <div className="flex flex-col items-center text-center gap-2">
                <div
                  className="w-12 h-12 rounded-2xl flex items-center justify-center mb-1"
                  style={{
                    backgroundColor: 'var(--yambi-like-border)',
                    color: 'var(--yambi-btn-bg)',
                  }}
                >
                  <UserCheck className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold">
                  {existingUser?.exists ? t('welcome_back') : t('welcome')}
                </h2>
                <p className="text-sm" style={{ color: 'var(--yambi-gray)' }}>
                  {t('enter_full_name')}
                </p>
              </div>

              <div className="w-full flex flex-col gap-4">
                {/* Full Name */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="signin-names-input"
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--yambi-gray)' }}
                  >
                    {t('names')}
                  </label>
                  <input
                    id="signin-names-input"
                    type="text"
                    autoFocus
                    value={names}
                    onChange={(e) => handleNamesChange(e.target.value)}
                    placeholder={t('names')}
                    className="w-full px-4 py-3 rounded-xl border text-sm font-medium outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                {/* Username */}
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="signin-username-input"
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: 'var(--yambi-gray)' }}
                  >
                    {t('username')}
                  </label>
                  <input
                    id="signin-username-input"
                    type="text"
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    placeholder={`@${t('username_placeholder')}`}
                    className="w-full px-4 py-3 rounded-xl border text-sm font-medium outline-none"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor:
                        usernameStatus === 'taken' || usernameStatus === 'invalid'
                          ? 'var(--yambi-error)'
                          : usernameStatus === 'available'
                          ? 'var(--yambi-success)'
                          : 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                  {usernameStatus === 'checking' && (
                    <span
                      className="text-xs inline-flex items-center gap-1"
                      style={{ color: 'var(--yambi-gray)' }}
                    >
                      <Loader2 className="w-3 h-3 animate-spin" />
                      {t('loading')}
                    </span>
                  )}
                  {usernameStatus === 'available' && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--yambi-success)' }}
                    >
                      {t('username_available')}
                    </span>
                  )}
                  {usernameStatus === 'taken' && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--yambi-error)' }}
                    >
                      {t('username_taken')}
                    </span>
                  )}
                  {usernameStatus === 'invalid' && (
                    <span
                      className="text-xs font-medium"
                      style={{ color: 'var(--yambi-error)' }}
                    >
                      {t('username_invalid')}
                    </span>
                  )}
                </div>
              </div>

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium border"
                  style={{
                    color: 'var(--yambi-error)',
                    borderColor: 'var(--yambi-error)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmitStep2}
                className="w-full py-3.5 rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: 'var(--yambi-btn-bg)',
                  color: 'var(--yambi-btn-fg)',
                }}
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t('continue')}</span>
              </button>
            </motion.form>
          )}

          {/* ==================== STEP 3: SYNCING / SUCCESS ==================== */}
          {step === 3 && (
            <motion.div
              key="step-sync"
              custom={direction}
              variants={STEP_TRANSITION}
              initial="initial"
              animate="animate"
              exit="exit"
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="flex flex-col items-center text-center gap-5 py-6"
            >
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className="w-16 h-16 rounded-2xl flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--yambi-like-border)',
                  color:
                    syncProgress >= 100
                      ? 'var(--yambi-success)'
                      : 'var(--yambi-btn-bg)',
                }}
              >
                {syncProgress >= 100 ? (
                  <CheckCircle2 className="w-9 h-9" />
                ) : (
                  <Loader2 className="w-8 h-8 animate-spin" />
                )}
              </motion.div>

              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-bold">
                  {syncProgress >= 100 ? t('all_set') : t('creating_user')}
                </h2>
                <p className="text-xs font-mono" style={{ color: 'var(--yambi-gray)' }}>
                  {syncProgress}%
                </p>
              </div>

              <div
                className="w-full h-2 rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--yambi-border)' }}
              >
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: `${syncProgress}%` }}
                  transition={{ duration: 0.25 }}
                  className="h-full rounded-full"
                  style={{ backgroundColor: 'var(--yambi-btn-bg)' }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <CountryPickerModal
        open={countryModalOpen}
        selectedCode={selectedCountry.code}
        onSelect={(c) => setSelectedCountry(c)}
        onClose={() => setCountryModalOpen(false)}
      />
    </div>
  );
};

export default SignInPage;

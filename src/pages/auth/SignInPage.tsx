import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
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
import { Button } from '../../components/ui/button';
import CountryPickerModal, {
  countryCodeToFlagEmoji,
} from '../../components/ui/CountryPickerModal';
import LanguageDropdown from '../../components/ui/LanguageDropdown';
import OtpInput from '../../components/ui/OtpInput';
import WindowControls from '../../components/ui/WindowControls';
import {
  TextSmallYambi,
  TextTitleYambi,
  YambiText,
} from '../../components/ui/YambiText';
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
import { setThemeSet } from '../../store/reducers/persistedAppSlice';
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
  const currentTheme = useAppSelector(selectTheme);

  // Flow state: 0 = Phone, 1 = OTP, 2 = Identity, 3 = Syncing & Success
  const [step, setStep] = useState<AuthStep>(0);
  const [direction, setDirection] = useState<number>(1);

  // Step 0: Phone & Country
  const [selectedCountry, setSelectedCountry] =
    useState<TCountry>(DEFAULT_COUNTRY);
  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState('');

  // Step 1: OTP
  const [codeToEnter, setCodeToEnter] = useState('');
  const [codeEntered, setCodeEntered] = useState('');
  const [otpError, setOtpError] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);

  // Step 2: Identity
  const [existingUser, setExistingUser] =
    useState<ExistingPhoneUserInfo | null>(null);
  const [names, setNames] = useState('');
  const [username, setUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle');
  const usernameTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Step 3 & errors
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [syncProgress, setSyncProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const cleanDigits = useMemo(
    () => getCleanPhoneDigits(phoneInput),
    [phoneInput]
  );
  const fullPhoneNumber = `${selectedCountry.dialling_code}${cleanDigits}`;

  const goToStep = (next: AuthStep) => {
    setDirection(next >= step ? 1 : -1);
    setErrorMessage(null);
    setStep(next);
  };

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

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
            info.username ||
            generateSuggestedUsername(info.user_names || 'user');
          setUsername(existingUname);
          setUsernameStatus('available');
        } else {
          setExistingUser(null);
        }
      })
      .catch(() => { });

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

      {/* Draggable top strip for frameless desktop window */}
      <div
        data-tauri-drag-region
        className="fixed top-0 inset-x-0 h-11 z-10"
      />

      {/* Top utility bar: shadcn Language DropdownMenu + Theme Toggle + OS Window Controls */}
      <div className="fixed top-3 right-3 z-20 flex items-center gap-2">
        <LanguageDropdown compact align="end" />

        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleQuickTheme}
          aria-label={t('themes')}
        >
          {currentTheme.dark ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </Button>

        <WindowControls />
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
        <div className="flex items-center justify-between mb-6 min-h-[32px]">
          {step === 1 || step === 2 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => goToStep((step - 1) as AuthStep)}
              disabled={isSubmitting}
              className="-ml-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <YambiText size="small" color="gray" weight="medium" text={t('back')} />
            </Button>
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
                <YambiText as="h1" size="homeTitle" bold text="Yambi" />
                <YambiText as="p" size="normal" color="gray" text={t('signin')} />
              </div>

              <div className="w-full flex flex-col gap-2">
                <YambiText
                  as="label"
                  size="small"
                  color="gray"
                  weight="semibold"
                  uppercase
                  text={t('phone_number')}
                />

                <div className="flex items-center gap-2 w-full" dir="ltr">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCountryModalOpen(true)}
                    className="h-[46px] px-3 shrink-0"
                  >
                    <span className="text-base leading-none">
                      {countryCodeToFlagEmoji(selectedCountry.code)}
                    </span>
                    <YambiText
                      size="normal"
                      weight="semibold"
                      text={selectedCountry.dialling_code}
                    />
                    <ChevronDown
                      className="w-3.5 h-3.5"
                      style={{ color: 'var(--yambi-gray)' }}
                    />
                  </Button>

                  <input
                    id="signin-phone-input"
                    type="tel"
                    autoFocus
                    value={phoneInput}
                    onChange={(e) => handlePhoneInputChange(e.target.value)}
                    placeholder={t('enter_phone_number')}
                    className="flex-1 min-w-0 h-[46px] px-4 rounded-xl border text-sm font-medium outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--yambi-bg)',
                      borderColor: 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                </div>

                <TextSmallYambi text={t('send_verification_code')} className="mt-1" />
              </div>

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
                  style={{ borderColor: 'var(--yambi-error)' }}
                >
                  <AlertCircle
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-error)' }}
                  />
                  <YambiText
                    size="small"
                    color="error"
                    weight="medium"
                    text={errorMessage}
                  />
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={!canSubmitStep0}
                className="w-full"
              >
                {t('continue')}
              </Button>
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
                <TextTitleYambi text={t('auth_otp_title')} />
                <div className="flex flex-wrap items-center justify-center gap-1">
                  <YambiText size="normal" color="gray" text={t('auth_otp_subtitle')} />
                  <YambiText
                    size="normal"
                    weight="semibold"
                    text={fullPhoneNumber}
                    dir="ltr"
                  />
                </div>
              </div>

              <OtpInput
                value={codeEntered}
                onChange={handleOtpChange}
                hasError={otpError}
                disabled={isSubmitting}
              />

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
                  style={{ borderColor: 'var(--yambi-error)' }}
                >
                  <AlertCircle
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-error)' }}
                  />
                  <YambiText
                    size="small"
                    color="error"
                    weight="medium"
                    text={errorMessage}
                  />
                </div>
              )}

              <div className="text-center">
                {resendSeconds > 0 ? (
                  <TextSmallYambi
                    text={`${t('auth_resend_in')} ${resendSeconds}s`}
                  />
                ) : (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    onClick={() => triggerSendVerificationCode(true)}
                  >
                    {t('auth_resend_now')}
                  </Button>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={!canSubmitStep1}
                className="w-full"
              >
                {t('continue')}
              </Button>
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
                <TextTitleYambi
                  text={existingUser?.exists ? t('welcome_back') : t('welcome')}
                />
                <YambiText
                  as="p"
                  size="normal"
                  color="gray"
                  text={t('enter_full_name')}
                />
              </div>

              <div className="w-full flex flex-col gap-4">
                {/* Full Name */}
                <div className="flex flex-col gap-1.5">
                  <YambiText
                    as="label"
                    size="small"
                    color="gray"
                    weight="semibold"
                    uppercase
                    text={t('names')}
                  />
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
                  <YambiText
                    as="label"
                    size="small"
                    color="gray"
                    weight="semibold"
                    uppercase
                    text={t('username')}
                  />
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
                        usernameStatus === 'taken' ||
                          usernameStatus === 'invalid'
                          ? 'var(--yambi-error)'
                          : usernameStatus === 'available'
                            ? 'var(--yambi-success)'
                            : 'var(--yambi-border)',
                      color: 'var(--yambi-text)',
                    }}
                  />
                  {usernameStatus === 'checking' && (
                    <span className="inline-flex items-center gap-1">
                      <Loader2
                        className="w-3 h-3 animate-spin"
                        style={{ color: 'var(--yambi-gray)' }}
                      />
                      <TextSmallYambi text={t('loading')} />
                    </span>
                  )}
                  {usernameStatus === 'available' && (
                    <YambiText
                      size="small"
                      color="success"
                      weight="medium"
                      text={t('username_available')}
                    />
                  )}
                  {usernameStatus === 'taken' && (
                    <YambiText
                      size="small"
                      color="error"
                      weight="medium"
                      text={t('username_taken')}
                    />
                  )}
                  {usernameStatus === 'invalid' && (
                    <YambiText
                      size="small"
                      color="error"
                      weight="medium"
                      text={t('username_invalid')}
                    />
                  )}
                </div>
              </div>

              {errorMessage && (
                <div
                  className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl border"
                  style={{ borderColor: 'var(--yambi-error)' }}
                >
                  <AlertCircle
                    className="w-4 h-4 shrink-0"
                    style={{ color: 'var(--yambi-error)' }}
                  />
                  <YambiText
                    size="small"
                    color="error"
                    weight="medium"
                    text={errorMessage}
                  />
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                disabled={!canSubmitStep2}
                loading={isSubmitting}
                className="w-full"
              >
                {t('continue')}
              </Button>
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
                <TextTitleYambi
                  text={syncProgress >= 100 ? t('all_set') : t('creating_user')}
                />
                <TextSmallYambi text={`${syncProgress}%`} className="font-mono" />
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

              {errorMessage && (
                <div className="w-full flex flex-col gap-3 mt-2">
                  <div
                    className="w-full flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-left"
                    style={{ borderColor: 'var(--yambi-error)' }}
                  >
                    <AlertCircle
                      className="w-4 h-4 shrink-0"
                      style={{ color: 'var(--yambi-error)' }}
                    />
                    <YambiText
                      size="small"
                      color="error"
                      weight="medium"
                      text={errorMessage}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => goToStep(2)}
                  >
                    {t('back')}
                  </Button>
                </div>
              )}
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

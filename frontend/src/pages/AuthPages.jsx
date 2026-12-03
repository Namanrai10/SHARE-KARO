import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import colleges from '../data/colleges.json';
import statesCities from '../data/india-states-cities.json';
import LanguageToggle from '../components/LanguageToggle';
import ThemeToggle from '../components/ThemeToggle';
import { Button } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api, errorKey } from '../lib/api';

const cityNames = [...new Set(statesCities.flatMap((entry) => entry.cities))].sort((a, b) => a.localeCompare(b));

function AuthFrame({ children, art = true }) {
  const { t } = useTranslation();
  return <div className="auth-page"><header className="auth-top"><Link to="/" className="landing-brand"><span className="brand-mark">S</span><span>{t('brand')}</span></Link><div><ThemeToggle /><LanguageToggle /></div></header>
    <div className={`auth-content ${art ? '' : 'auth-content-centered'}`}>
      {art && <aside className="auth-visual"><div className="auth-visual-orb" /><div className="auth-visual-top"><span className="eyebrow"><ShieldCheck size={14} />{t('common.verified')}</span><h2>{t('landing.title')}</h2><p>{t('landing.description')}</p></div><div className="auth-visual-item">📚<span>{t('category.books')}</span></div><div className="auth-visual-item auth-visual-item-two">🔌<span>{t('category.electronics')}</span></div><div className="auth-visual-item auth-visual-item-three">🏸<span>{t('category.sports')}</span></div><div className="auth-visual-note">{t('taglineHi')}</div></aside>}
      <main className="auth-form-wrap">{children}</main>
    </div>
    <footer className="auth-footer">{t('tagline')}</footer>
  </div>;
}

function FormField({ label, error, children, hint }) {
  return <label className={`form-field ${error ? 'field-error' : ''}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}{error && <small className="error-text">{error}</small>}</label>;
}

function PasswordInput({ register, name = 'password', placeholder }) {
  const [visible, setVisible] = useState(false);
  return <div className="password-input"><input type={visible ? 'text' : 'password'} autoComplete={name === 'password' ? 'current-password' : 'new-password'} placeholder={placeholder} {...register(name)} /><button type="button" onClick={() => setVisible((value) => !value)} aria-label={placeholder}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>;
}

function formError(error, t) {
  return t(`errors.${errorKey(error)}`, { defaultValue: t('common.error') });
}

export function LoginPage() {
  const { t } = useTranslation();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const schema = z.object({ email: z.string().email(), password: z.string().min(1) });
  const { register, handleSubmit, formState: { errors, isSubmitting }, setValue } = useForm({ resolver: zodResolver(schema), defaultValues: { email: location.state?.email || '', password: '' } });
  const submit = async (values) => {
    try {
      const { data } = await api.post('/auth/login', values);
      signIn(data);
      navigate('/app');
    } catch (error) {
      toast.error(formError(error, t));
      if (errorKey(error) === 'EMAIL_NOT_VERIFIED') {
        setValue('email', values.email);
        navigate(`/verify-otp?email=${encodeURIComponent(values.email)}`);
      }
    }
  };
  return <AuthFrame><div className="auth-heading"><div className="auth-kicker">{t('auth.welcome')}</div><h1>{t('auth.welcome')}</h1><p>{t('auth.loginText')}</p></div>
    <form className="auth-form" onSubmit={handleSubmit(submit)}>
      <FormField label={t('auth.email')} error={errors.email && t('errors.INVALID_INPUT')}><input type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} /></FormField>
      <FormField label={t('auth.password')} error={errors.password && t('errors.INVALID_INPUT')}><PasswordInput register={register} placeholder={t('auth.password')} /></FormField>
      <div className="form-inline-link"><Link to="/forgot-password">{t('auth.forgot')}</Link></div>
      <Button loading={isSubmitting} type="submit" className="button-full">{t('auth.loginButton')} <ArrowRight size={16} /></Button>
    </form>
    <div className="auth-switch">{t('auth.noAccount')} <Link to="/register">{t('auth.registerButton')}</Link></div>
  </AuthFrame>;
}

export function RegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [otherCollege, setOtherCollege] = useState(false);
  const schema = z.object({ name: z.string().min(2), email: z.string().email(), phone: z.string().regex(/^\+?91[6-9]\d{9}$/), city: z.string().min(2), college: z.string().min(2), otherCollege: z.string().optional(), password: z.string().min(8).max(72) });
  const { register, handleSubmit, formState: { errors, isSubmitting }, watch } = useForm({ resolver: zodResolver(schema), defaultValues: { college: '', city: '', phone: '', name: '' } });
  const college = watch('college');
  const submit = async (values) => {
    const payload = { ...values, college: values.college === 'Other' ? values.otherCollege : values.college };
    delete payload.otherCollege;
    try {
      const { data } = await api.post('/auth/register', payload);
      localStorage.setItem('sharekaro_pending_email', values.email);
      toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.ACCOUNT_CREATED') }));
      navigate(`/verify-otp?email=${encodeURIComponent(values.email)}`);
    } catch (error) { toast.error(formError(error, t)); }
  };
  return <AuthFrame><div className="auth-heading"><div className="auth-kicker">{t('auth.create')}</div><h1>{t('auth.create')}</h1><p>{t('auth.registerText')}</p></div>
    <form className="auth-form auth-form-grid" onSubmit={handleSubmit(submit)}>
      <FormField label={t('auth.name')} error={errors.name && t('errors.INVALID_INPUT')}><input autoComplete="name" placeholder={t('auth.name')} {...register('name')} /></FormField>
      <FormField label={t('auth.email')} error={errors.email && t('errors.INVALID_INPUT')}><input type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} /></FormField>
      <FormField label={t('auth.phone')} error={errors.phone && t('errors.INVALID_INPUT')}><input type="tel" autoComplete="tel" placeholder="+91 98765 43210" {...register('phone')} /></FormField>
      <FormField label={t('auth.city')} error={errors.city && t('errors.INVALID_INPUT')}><select {...register('city')}><option value="">{t('auth.city')}</option>{cityNames.map((city) => <option key={city}>{city}</option>)}</select></FormField>
      <FormField label={t('auth.college')} error={errors.college && t('errors.INVALID_INPUT')}><select {...register('college')} onChange={(event) => { register('college').onChange(event); setOtherCollege(event.target.value === 'Other'); }}><option value="">{t('auth.college')}</option>{colleges.map((name) => <option key={name}>{name}</option>)}</select></FormField>
      {otherCollege && <FormField label={t('auth.otherCollege')} error={errors.otherCollege && t('errors.INVALID_INPUT')}><input placeholder={t('auth.otherCollege')} {...register('otherCollege')} /></FormField>}
      <FormField label={t('auth.password')} error={errors.password && t('auth.passwordHelp')} hint={t('auth.passwordHelp')}><PasswordInput register={register} placeholder={t('auth.password')} /></FormField>
      <p className="form-consent">{t('auth.agree')}</p>
      <Button loading={isSubmitting} type="submit" className="button-full">{t('auth.registerButton')} <ArrowRight size={16} /></Button>
    </form>
    <div className="auth-switch">{t('auth.hasAccount')} <Link to="/login">{t('auth.loginButton')}</Link></div>
  </AuthFrame>;
}

export function VerifyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const email = params.get('email') || localStorage.getItem('sharekaro_pending_email') || '';
  const schema = z.object({ email: z.string().email(), otp: z.string().regex(/^\d{6}$/) });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { email, otp: '' } });
  const submit = async (values) => {
    try {
      const { data } = await api.post('/auth/verify-otp', values);
      localStorage.removeItem('sharekaro_pending_email');
      toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.EMAIL_VERIFIED') }));
      navigate('/login', { state: { email: values.email } });
    } catch (error) { toast.error(formError(error, t)); }
  };
  const resend = async () => {
    try { const { data } = await api.post('/auth/resend-otp', { email }); toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.OTP_SENT') })); }
    catch (error) { toast.error(formError(error, t)); }
  };
  return <AuthFrame art={false}><div className="auth-heading"><Link to="/register" className="back-link"><ArrowLeft size={15} />{t('common.back')}</Link><div className="auth-kicker">✦</div><h1>{t('auth.otpTitle')}</h1><p>{t('auth.otpText', { email })}</p></div>
    <form className="auth-form" onSubmit={handleSubmit(submit)}>
      <input type="hidden" {...register('email')} />
      <FormField label={t('auth.otp')} error={errors.otp && t('errors.INVALID_INPUT')}><input className="otp-input" inputMode="numeric" maxLength={6} autoComplete="one-time-code" placeholder="000000" {...register('otp')} /></FormField>
      <Button loading={isSubmitting} type="submit" className="button-full">{t('auth.verify')} <ArrowRight size={16} /></Button>
      <button type="button" className="plain-button button-full" onClick={resend}>{t('auth.resend')}</button>
    </form></AuthFrame>;
}

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const schema = z.object({ email: z.string().email() });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const submit = async (values) => {
    try {
      const { data } = await api.post('/auth/forgot-password', values);
      toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.OTP_SENT') }));
      navigate(`/reset-password?email=${encodeURIComponent(values.email)}`);
    } catch (error) { toast.error(formError(error, t)); }
  };
  return <AuthFrame art={false}><div className="auth-heading"><Link to="/login" className="back-link"><ArrowLeft size={15} />{t('common.back')}</Link><div className="auth-kicker">✦</div><h1>{t('auth.forgotTitle')}</h1><p>{t('auth.forgotText')}</p></div>
    <form className="auth-form" onSubmit={handleSubmit(submit)}><FormField label={t('auth.email')} error={errors.email && t('errors.INVALID_INPUT')}><input type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} /></FormField><Button loading={isSubmitting} type="submit" className="button-full">{t('auth.sendCode')} <ArrowRight size={16} /></Button></form></AuthFrame>;
}

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const schema = z.object({ email: z.string().email(), otp: z.string().regex(/^\d{6}$/), newPassword: z.string().min(8).max(72) });
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema), defaultValues: { email: params.get('email') || '', otp: '', newPassword: '' } });
  const submit = async (values) => {
    try {
      const { data } = await api.post('/auth/reset-password', values);
      toast.success(t(`errors.${data.code}`, { defaultValue: t('errors.PASSWORD_UPDATED') }));
      navigate('/login', { state: { email: values.email } });
    } catch (error) { toast.error(formError(error, t)); }
  };
  return <AuthFrame art={false}><div className="auth-heading"><Link to="/login" className="back-link"><ArrowLeft size={15} />{t('common.back')}</Link><div className="auth-kicker">✦</div><h1>{t('auth.reset')}</h1><p>{t('auth.forgotText')}</p></div>
    <form className="auth-form" onSubmit={handleSubmit(submit)}><FormField label={t('auth.email')} error={errors.email && t('errors.INVALID_INPUT')}><input type="email" autoComplete="email" {...register('email')} /></FormField><FormField label={t('auth.otp')} error={errors.otp && t('errors.INVALID_INPUT')}><input inputMode="numeric" maxLength={6} placeholder="000000" {...register('otp')} /></FormField><FormField label={t('auth.newPassword')} error={errors.newPassword && t('auth.passwordHelp')} hint={t('auth.passwordHelp')}><PasswordInput register={register} name="newPassword" placeholder={t('auth.newPassword')} /></FormField><Button loading={isSubmitting} type="submit" className="button-full">{t('auth.reset')} <ArrowRight size={16} /></Button></form></AuthFrame>;
}

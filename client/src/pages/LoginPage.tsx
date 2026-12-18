import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';
import { AuthShell } from '../components/AuthShell';
import { Input } from '../components/ui/FormControls';
import { Button } from '../components/ui/Button';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setEmail('demo@leadpulse.local');
    setPassword('DemoPass123!');
  };

  return (
    <AuthShell
      title="Sign in to LeadPulse"
      subtitle="Access your business workspace, follow-up radar, and AI customer insights."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            {error}
          </div>
        )}

        <Input
          label="Email Address"
          type="email"
          placeholder="you@yourbusiness.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
        />

        <Input
          label="Password"
          type="password"
          placeholder="Enter your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          autoComplete="current-password"
        />

        <Button type="submit" loading={loading} className="w-full">
          <span>Sign In</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </form>

      <div className="mt-5 rounded-md border border-[#E6E8EC] bg-[#F6F7F9] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#111827]">Sample Development Workspace</p>
            <p className="mt-0.5 truncate font-mono text-[11px] text-[#6B7280]">
              demo@leadpulse.local / DemoPass123!
            </p>
          </div>
          <Button type="button" size="xs" variant="outline" onClick={fillDemo}>
            Fill Demo
          </Button>
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-[#6B7280]">
        New to LeadPulse?{' '}
        <Link to="/register" className="font-semibold text-[#0D7A5F] hover:text-[#0A634D]">
          Create your business account
        </Link>
      </p>
    </AuthShell>
  );
}

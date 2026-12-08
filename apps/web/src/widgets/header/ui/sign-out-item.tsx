'use client';

import { Loader2, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { DropdownMenuItem } from '@/shared/ui/dropdown-menu';
import { signOutRequest } from '../api/sign-out';

/** "Sign out" entry for a dropdown menu: ends the session, then goes to the login page. */
export const SignOutItem = () => {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    setBusy(true);
    try {
      await signOutRequest();
    } catch {
      toast.error('Could not reach the shop — signed out on this device.');
    }
    router.replace('/login');
    router.refresh();
  };

  return (
    <DropdownMenuItem
      disabled={busy}
      onSelect={(e) => {
        e.preventDefault();
        void signOut();
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <LogOut />}
      Sign out
    </DropdownMenuItem>
  );
};

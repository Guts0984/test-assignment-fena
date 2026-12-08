import { type NextRequest, NextResponse } from 'next/server';
import { decideRoute } from '@/shared/lib/auth-routing';

/** Next 16 request proxy (formerly middleware): auth redirects only. */
export const proxy = (req: NextRequest): NextResponse => {
  const decision = decideRoute({
    pathname: req.nextUrl.pathname,
    search: req.nextUrl.search,
    hasSession: (req.cookies.get('fena_sid')?.value ?? '') !== '',
  });
  switch (decision.kind) {
    case 'next':
      return NextResponse.next();
    case 'redirect':
      return NextResponse.redirect(new URL(decision.to, req.url));
    case 'unauthorized':
      return NextResponse.json(
        { error: { code: 'UNAUTHENTICATED', message: 'Please sign in' } },
        { status: 401 },
      );
  }
};

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|ico|webp)$).*)'],
};

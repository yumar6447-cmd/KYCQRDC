import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const PROTECTED_PREFIXES = ['/member', '/executive', '/school', '/admin'];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey || url.includes('YOUR-PROJECT-REF')) {
    return response;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && !user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (user && isProtected) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role_type, status')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!profile || profile.status !== 'active') {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('error', 'inactive_account');
      return NextResponse.redirect(loginUrl);
    }

    if (pathname.startsWith('/admin') && profile.role_type !== 'super_admin') {
      return NextResponse.redirect(new URL('/login?error=unauthorized', request.url));
    }

    if (pathname.startsWith('/member') && profile.role_type === 'executive') {
      return NextResponse.redirect(new URL('/executive', request.url));
    }

    if (pathname.startsWith('/executive')) {
      if (profile.role_type !== 'super_admin') {
        const { data: profRow } = await supabase
          .from('profiles')
          .select('id')
          .eq('user_id', user.id)
          .maybeSingle();
        if (!profRow) {
          return NextResponse.redirect(new URL('/member', request.url));
        }
        const { count } = await supabase
          .from('office_tenures')
          .select('*', { count: 'exact', head: true })
          .eq('profile_id', profRow.id)
          .eq('is_active', true);
        if (!count || count === 0) {
          return NextResponse.redirect(new URL('/member', request.url));
        }
      }
    }

    if (pathname.startsWith('/school') && !['school', 'super_admin'].includes(profile.role_type)) {
      return NextResponse.redirect(new URL('/login?error=unauthorized', request.url));
    }

    // Enforce 2FA (AAL2) for Super Admin on /admin/* (except /admin/security for initial enrollment)
    if (pathname.startsWith('/admin') && !pathname.startsWith('/admin/security')) {
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal && aal.currentLevel !== 'aal2') {
        return NextResponse.redirect(new URL('/admin/security?mfa=required', request.url));
      }
    }
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|logo.png|manifest.json|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};

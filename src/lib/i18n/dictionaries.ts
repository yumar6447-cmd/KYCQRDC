export type Locale = 'en' | 'ha' | 'ar';

export function isRtl(locale: Locale): boolean {
  return locale === 'ar';
}

export interface Dictionary {
  orgShort: string;
  orgFull: string;
  address: string;
  nav: {
    home: string;
    about: string;
    executives: string;
    programs: string;
    news: string;
    media: string;
    byeLaw: string;
    contact: string;
    apply: string;
    schoolRegister: string;
    login: string;
  };
  hero: {
    badge: string;
    title: string;
    subtitle: string;
    ctaApply: string;
    ctaSchool: string;
    ctaLogin: string;
  };
  objectives: {
    title: string;
    items: string[];
  };
  activities: {
    title: string;
    list: string[];
  };
  login: {
    title: string;
    subtitle: string;
    emailLabel: string;
    passwordLabel: string;
    submit: string;
    mfaTitle: string;
    mfaSubtitle: string;
    mfaVerify: string;
    roles: {
      member: string;
      executive: string;
      school: string;
      super_admin: string;
    };
  };
  portal?: {
    menu: string;
    signOut: string;
    quickGuide: string;
    contactSupport: string;
    emptyState: string;
    saving: string;
  };
  reviewNotice?: string;
}

export const dictionaries: Record<Locale, Dictionary> = {
  en: {
    orgShort: 'KYCQRDC',
    orgFull: "Kadaure Youth Committee for Qur'anic Recitation and Development Concept",
    address: 'Sarki Magaji Road, Kadaure New Millennium City, Kaduna',
    nav: {
      home: 'Home',
      about: 'About',
      executives: 'Executives',
      programs: 'Programs',
      news: 'News',
      media: 'Media',
      byeLaw: 'Bye-Law',
      contact: 'Contact',
      apply: 'Join Us',
      schoolRegister: 'School Registration',
      login: 'Login',
    },
    hero: {
      badge: 'Official Committee Portal & PWA',
      title: "Uniting Schools & Youth Through Qur'anic Knowledge and Character",
      subtitle:
        'A transparent, mobile-first platform for members, executives, and partner schools of KYCQRDC, Kadaure New Millennium City, Kaduna.',
      ctaApply: 'New Member Application',
      ctaSchool: 'Register a School',
      ctaLogin: 'Portal Login',
    },
    objectives: {
      title: 'Our Core Objectives',
      items: [
        'Unite the schools under one coordinated system.',
        'Encourage students to seek knowledge and act upon it.',
        'Develop the community and build the character of its youth.',
      ],
    },
    activities: {
      title: 'Key Activities & Programs',
      list: ['Matayassara', 'Musabaqa', 'Muhadara', 'Musaffa', 'Inter-School Competitions'],
    },
    login: {
      title: 'Portal Sign In',
      subtitle: 'Select your portal role and sign in securely.',
      emailLabel: 'Email Address',
      passwordLabel: 'Password',
      submit: 'Sign In',
      mfaTitle: 'Two-Step Verification Required',
      mfaSubtitle: 'Enter the 6-digit code from your authenticator app to access Super Admin.',
      mfaVerify: 'Verify & Continue',
      roles: {
        member: 'Member',
        executive: 'Executive',
        school: 'School',
        super_admin: 'Super Admin',
      },
    },
    portal: {
      menu: 'Menu',
      signOut: 'Sign Out',
      quickGuide: 'Quick Guide',
      contactSupport: 'Contact Support',
      emptyState: 'No records found yet.',
      saving: 'Saving...',
    },
  },
  ha: {
    orgShort: 'KYCQRDC',
    orgFull: "Kwamitin Matasa na Kadaure don Karatun Alqur'ani da Ci Gaba",
    address: 'Titin Sarki Magaji, Kadaure New Millennium City, Kaduna',
    nav: {
      home: 'Gida',
      about: 'Game da Mu',
      executives: 'Shugabanni',
      programs: 'Shirye-shirye',
      news: 'Labarai',
      media: 'Kafofin',
      byeLaw: 'Dokoki',
      contact: 'Tuntuba',
      apply: 'Shiga Kwamiti',
      schoolRegister: 'Rajistar Makaranta',
      login: 'Shiga Shafi',
    },
    hero: {
      badge: 'Shafin Kwamiti na Hukuma',
      title: "Haɗa Makarantu da Matasa Ta Hanyar Ilimin Alqur'ani da Kyawawan Ɗabi'u",
      subtitle:
        'Shafi mai sauƙin amfani a wayar hannu don mambobi, shugabanni, da makarantu na KYCQRDC, Kaduna.',
      ctaApply: 'Neman Zama Mamba',
      ctaSchool: 'Yi Rajistar Makaranta',
      ctaLogin: 'Shiga Shafi',
    },
    objectives: {
      title: 'Manufofinmu',
      items: [
        'Haɗa makarantu ƙarƙashin tsari guda ɗaya.',
        'Ƙarfafa ɗalibai su nemi ilimi kuma su yi aiki da shi.',
        'Bunƙasa al’umma da gina tarbiyyar matasa.',
      ],
    },
    activities: {
      title: 'Ayyuka da Shirye-shirye',
      list: ['Matayassara', 'Musabaqa', 'Muhadara', 'Musaffa', 'Gasar Makarantu'],
    },
    login: {
      title: 'Shiga Shafi',
      subtitle: 'Zaɓi matsayinka ka shiga cikin tsaro.',
      emailLabel: 'Imel',
      passwordLabel: 'Kalmar Sirri',
      submit: 'Shiga',
      mfaTitle: 'Tabbatarwa ta Mataki Biyu',
      mfaSubtitle: 'Shigar da lambar sirri ta tantancewa don shiga shafin Super Admin.',
      mfaVerify: 'Tabbatar',
      roles: {
        member: 'Mamba',
        executive: 'Shugaba',
        school: 'Makaranta',
        super_admin: 'Super Admin',
      },
    },
    portal: {
      menu: 'Menu',
      signOut: 'Fita',
      quickGuide: 'Jagora',
      contactSupport: 'Tuntubi Tallafi',
      emptyState: 'Babu bayanai tukuna.',
      saving: 'Ana adanawa...',
    },
    reviewNotice: 'Hausa text pending human review by committee.',
  },
  ar: {
    orgShort: 'KYCQRDC',
    orgFull: 'لجنة شباب كدوري لتلاوة القرآن الكريم والتنمية',
    address: 'شارع سركي ماجاجي، مدينة كدوري الجديدة، كادونا',
    nav: {
      home: 'الرئيسية',
      about: 'من نحن',
      executives: 'الهيئة التنفيذية',
      programs: 'البرامج',
      news: 'الأخبار',
      media: 'الوسائط',
      byeLaw: 'اللائحة',
      contact: 'اتصل بنا',
      apply: 'طلب عضوية',
      schoolRegister: 'تسجيل مدرسة',
      login: 'تسجيل الدخول',
    },
    hero: {
      badge: 'البوابة الرسمية للجنة',
      title: 'توحيد المدارس والشباب عبر علوم القرآن الكريم وبناء الأخلاق',
      subtitle:
        'منصة آمنة وسريعة الاستجابة لأعضاء ومسؤولي ومدارس لجنة شباب كدوري، كادونا.',
      ctaApply: 'تقديم طلب عضوية',
      ctaSchool: 'تسجيل مدرسة',
      ctaLogin: 'دخول البوابة',
    },
    objectives: {
      title: 'أهدافنا الأساسية',
      items: [
        'توحيد المدارس تحت نظام واحد متكامل.',
        'تشجيع الطلاب على طلب العلم والعمل به.',
        'تنمية المجتمع وبناء شخصية الشباب.',
      ],
    },
    activities: {
      title: 'الأنشطة والبرامج',
      list: ['متيسرة', 'مسابقة', 'محاضرة', 'مصفى', 'مسابقات بين المدارس'],
    },
    login: {
      title: 'تسجيل الدخول',
      subtitle: 'اختر دورك وسجّل الدخول بأمان.',
      emailLabel: 'البريد الإلكتروني',
      passwordLabel: 'كلمة المرور',
      submit: 'دخول',
      mfaTitle: 'التحقق بخطوتين مطلوب',
      mfaSubtitle: 'أدخل الرمز المكون من 6 أرقام من تطبيق المصادقة للدخول إلى المشرف العام.',
      mfaVerify: 'تحقق ومتابعة',
      roles: {
        member: 'عضو',
        executive: 'مسؤول تنفيذي',
        school: 'مدرسة',
        super_admin: 'المشرف العام',
      },
    },
    reviewNotice: 'النص العربي بانتظار المراجعة البشرية من اللجنة.',
  },
};

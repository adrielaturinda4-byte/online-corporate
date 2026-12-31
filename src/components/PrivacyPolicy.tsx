import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, CheckCircle, Mail, MapPin, ShieldCheck, X } from 'lucide-react';

interface PrivacyPolicyContentProps {
  onBack?: () => void;
  compact?: boolean;
}

export const PrivacyPolicyContent: React.FC<PrivacyPolicyContentProps> = ({
  onBack,
  compact = false,
}) => {
  return (
    <div className={compact ? 'space-y-6 text-sm leading-relaxed' : 'max-w-4xl mx-auto py-6 space-y-6'}>
      {onBack && !compact && (
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-oc-navy border border-oc-gold/20 text-xs font-bold text-oc-navy dark:text-oc-gold hover:bg-oc-gold/10 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </button>
      )}

      <div
        className={
          compact
            ? 'space-y-6 text-oc-navy-mid dark:text-gray-200'
            : 'bg-white dark:bg-oc-navy rounded-3xl p-6 sm:p-10 shadow-xl border border-oc-gold/15 space-y-7 text-oc-navy-mid dark:text-gray-200'
        }
      >
        {/* Header */}
        <div className="space-y-3 border-b border-oc-gold/15 pb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-oc-gold/15 text-oc-gold flex items-center justify-center shrink-0">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h1 className={compact ? 'text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light' : 'text-2xl sm:text-3xl font-serif font-bold text-oc-navy dark:text-oc-gold-light'}>
                Privacy Policy - Online Corporate 2026
              </h1>
              <p className="text-xs font-semibold text-oc-gold mt-0.5">
                Last updated: 30 December 2026
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300 pt-2">
            <p>
              Welcome to Online Corporate 2026. We connect people looking for jobs, employers looking for workers, professionals, employees, businesses looking for customers, and customers looking for products and services in Uganda.
            </p>
            <p>
              This Privacy Policy explains what information we collect, why we collect it, what is public, what is private, and how we protect it.
            </p>
          </div>
        </div>

        {/* 1. Information We Collect */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            1. Information We Collect
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            <li>
              <strong className="text-oc-navy dark:text-white">Account information:</strong> Email address and password when you sign up. If you sign in with Google, we receive your name, email address, and profile photo from Google. We do not receive your Google password.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Identity Card information:</strong> Name, profile photo, banner photo, occupation, specialty, industry, skills, location, contact phone number, website link, About description, Open to Work status, Resume/CV document, and Projects with photos and videos.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Business information:</strong> Business name, logo, category, location, contact details, products, services, prices, photos, and videos.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Jobs and applications:</strong> Job posts by employers, including title, type, and location, and your application, profile, CV, date applied, and application status when you apply.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Service Ads, products, and community posts:</strong> Title, description, price, photos, videos, and other information you post to advertise a service, product, business, or ad.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Events:</strong> Information you provide when you create or join an event.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Private messages:</strong> Messages you send to businesses, employers, professionals, employees, job seekers, and customers, including the time sent and whether it was read.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Book Call requests:</strong> Your name and contact information when you request a call from a business, professional, employee, or service provider.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Staff information:</strong> Employee email addresses added by a business owner in Staff Management.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Suggestions and feedback:</strong> Your account name, category, priority, and message when you contact Admin, and replies in that conversation.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Notifications and endorsements:</strong> Notifications about messages, applications, and other activity, and skill endorsements given to your profile.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Activity and device information:</strong> Your online status, what you search for, device type, browser, and pages visited.
            </li>
          </ul>
        </section>

        {/* 2. What Is Public */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            2. What Is Public
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Online Corporate 2026 is a public connecting platform. Your Identity Card is public and searchable by other users, including your name, profile photo, banner photo, occupation, specialty, skills, industry, location, contact phone number, website, About text, Open to Work status, Resume/CV, projects, followers, ratings, verified badge, and skill endorsements.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Business pages, job posts, service ads, products, community posts, and event posts are also public.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Please do not post private information you do not want the public to see, such as your home address, passwords, bank or mobile money PINs, or National ID number. If you add your phone number or CV to your Identity Card, anyone on the platform can see it and contact you.
          </p>
        </section>

        {/* 3. What Is Private */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            3. What Is Private
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            <li>
              <strong className="text-oc-navy dark:text-white">Private messages:</strong> Only you and the person you are talking to can see your conversation. Other users cannot see your private chats, and we do not read private messages for advertising. The person you chat with can see your online status, when a message was sent, and when it has been read.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Job applications:</strong> Your application is only shared with the employer you applied to. That employer can view your profile, message you, and update your status to Applied, Under Review, Interviewing, Offered, or Rejected.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Suggestions to Admin:</strong> Only you and the Admin team can see your suggestion conversation.
            </li>
            <li>
              <strong className="text-oc-navy dark:text-white">Your password:</strong> Stored securely. We cannot see your actual password, and we will never ask for it by email or message.
            </li>
          </ul>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            The only exception is safety. If a conversation, post, job, or ad is reported for scams, harassment, fraud, or abuse, our Admin Moderation team may review it to investigate and protect users.
          </p>
        </section>

        {/* 4. How We Use Your Information */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            4. How We Use Your Information
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We use your information to create and manage your account, show your Identity Card, business, jobs, products, and ads in search results, connect job seekers with employers, connect businesses and professionals with customers, allow private messaging, Book Call requests, job applications, community posts, and events, send notifications, improve search and the platform, prevent fraud and scams, moderate content, and contact you about your account.
          </p>
          <p className="text-sm leading-relaxed font-semibold text-oc-navy dark:text-white">
            We do not sell your personal information.
          </p>
        </section>

        {/* 5. Sharing Your Information */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            5. Sharing Your Information
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We share information only when you post it publicly, when you message or book a call with another user, when you apply for a job, when a business adds you as staff by email, with service providers who help us run the website such as hosting and Google sign-in, when required by law in Uganda, or to protect the safety of our users.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            If you call a phone number posted publicly, that call happens outside our platform.
          </p>
        </section>

        {/* 6. Notifications */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            6. Notifications
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We may notify you about new messages, job applications, application status changes, skill endorsements, Book Call requests, and other activity. A preview of a new message may appear in your notifications. You can delete notifications or clear all in the Notifications page.
          </p>
        </section>

        {/* 7. Cookies */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            7. Cookies
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We may use cookies to keep you logged in, remember preferences such as Dark Mode, and understand how people use the site. You can disable cookies in your browser, but some features may not work properly.
          </p>
        </section>

        {/* 8. Data Security */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            8. Data Security
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We take reasonable steps to protect your information. However, no website is 100% secure. Use a strong password and do not share it. Be careful with people who ask for money, verification codes, or personal documents. Online Corporate 2026 does not guarantee jobs, customers, or payments between users.
          </p>
        </section>

        {/* 9. Your Rights */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            9. Your Rights
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Under Uganda&apos;s Data Protection and Privacy Act, 2019, you have the right to access the personal information we hold about you, correct incorrect information in Edit Information, delete your account and personal information, and object to how we use your information. Contact us at the email below to use these rights.
          </p>
        </section>

        {/* 10. Children */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            10. Children
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You must be 18 years or older to create an account, apply for jobs, post a job, or advertise a business. Users under 18 may only use the platform with parent or guardian consent.
          </p>
        </section>

        {/* 11. Third-Party Links */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            11. Third-Party Links
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Profiles and posts may contain links to other websites. We are not responsible for their privacy practices or content.
          </p>
        </section>

        {/* 12. Changes to This Policy */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            12. Changes to This Policy
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We may update this Privacy Policy as our startup grows and new features are added. We will post the new version on this page and change the date at the top.
          </p>
        </section>

        {/* 13. Contact Us */}
        <section className="space-y-3 pt-2 border-t border-oc-gold/15">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            13. Contact Us
          </h2>
          <div className="bg-oc-cream dark:bg-white/5 border border-oc-gold/15 rounded-2xl p-4 sm:p-5 space-y-2 text-sm text-gray-700 dark:text-gray-200">
            <p className="font-bold text-oc-navy dark:text-oc-gold-light">
              Online Corporate 2026
            </p>
            <p className="flex items-center gap-2">
              <MapPin size={15} className="text-oc-gold shrink-0" />
              <span>Location: Kampala, Uganda</span>
            </p>
            <p className="flex items-center gap-2">
              <Mail size={15} className="text-oc-gold shrink-0" />
              <span>
                Email:{' '}
                <a
                  href="mailto:onlinecorporate.ug@gmail.com"
                  className="text-oc-gold hover:underline font-semibold"
                >
                  onlinecorporate.ug@gmail.com
                </a>
              </span>
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 pt-1">
              We currently operate online and do not have a public walk-in office or P.O. Box yet. Please contact us by email.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
};

interface PrivacyPolicyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept?: () => void;
  alreadyAccepted?: boolean;
}

export const PrivacyPolicyModal: React.FC<PrivacyPolicyModalProps> = ({
  isOpen,
  onClose,
  onAccept,
  alreadyAccepted = false,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Privacy Policy - Online Corporate 2026"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.18 }}
            onClick={e => e.stopPropagation()}
            className="bg-white dark:bg-oc-navy rounded-3xl shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col border border-oc-gold/25 overflow-hidden"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-oc-gold/15 shrink-0">
              <div className="flex items-center gap-2 text-oc-navy dark:text-oc-gold-light">
                <ShieldCheck size={18} className="text-oc-gold" />
                <span className="font-serif font-bold text-base">Privacy Policy</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close Privacy Policy"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
              <PrivacyPolicyContent compact />
            </div>

            {/* Footer Actions */}
            <div className="px-5 py-4 border-t border-oc-gold/15 bg-oc-cream/60 dark:bg-white/5 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-oc-gold/25 text-xs font-bold text-oc-navy dark:text-gray-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              >
                Close
              </button>
              {onAccept && (
                <button
                  type="button"
                  onClick={onAccept}
                  className="px-5 py-2.5 rounded-xl bg-oc-navy dark:bg-oc-gold text-oc-gold dark:text-oc-navy text-xs font-bold shadow-md hover:opacity-90 transition-opacity flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle size={15} />
                  <span>{alreadyAccepted ? 'Accepted' : 'I Have Read & Accept'}</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

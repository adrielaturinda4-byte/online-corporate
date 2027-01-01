import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, CheckCircle, FileText, Mail, MapPin, ShieldAlert, X } from 'lucide-react';

interface TermsAndConditionsContentProps {
  onBack?: () => void;
  compact?: boolean;
}

export const TermsAndConditionsContent: React.FC<TermsAndConditionsContentProps> = ({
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
              <FileText size={22} />
            </div>
            <div>
              <h1 className={compact ? 'text-xl font-serif font-bold text-oc-navy dark:text-oc-gold-light' : 'text-2xl sm:text-3xl font-serif font-bold text-oc-navy dark:text-oc-gold-light'}>
                Terms and Conditions - Online Corporate 2026
              </h1>
              <p className="text-xs font-semibold text-oc-gold mt-0.5">
                Last updated: 30 December 2026
              </p>
            </div>
          </div>

          <div className="space-y-2.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300 pt-2">
            <p>
              Welcome to Online Corporate 2026. By creating an account or using our platform, you agree to these Terms and Conditions. If you do not agree, please do not use the platform.
            </p>
            <p>
              Online Corporate 2026 connects job seekers, employers, professionals, employees, businesses, and customers in Uganda. We provide the platform to connect. We are not the employer, we do not hire for businesses, and we do not sell products for businesses.
            </p>
          </div>
        </div>

        {/* 1. Who Can Use Online Corporate 2026 */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            1. Who Can Use Online Corporate 2026
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You must be 18 years or older to create an account, apply for a job, post a job, or advertise a business. Users under 18 may only use the platform with parent or guardian consent.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You must provide true and accurate information, keep your password secure, and you are responsible for all activity on your account. One person should not create fake or duplicate accounts to mislead others.
          </p>
        </section>

        {/* 2. Your Identity Card and Profile */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            2. Your Identity Card and Profile
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Your Identity Card is public. You are responsible for the name, photo, occupation, specialty, skills, location, phone number, CV, projects, and other information you post.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Do not claim skills, qualifications, a job title, or a business you do not have. Do not use another person&apos;s photo, name, CV, or business logo.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Verified badges, ratings, followers, and skill endorsements do not guarantee that a person or business is honest or qualified. Always verify for yourself before hiring, paying, or sharing personal documents.
          </p>
        </section>

        {/* 3. Jobs and Job Applications */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            3. Jobs and Job Applications
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Employers must post real jobs with true title, type, location, and description. Job seekers must apply with true information and a true CV.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Online Corporate 2026 does not guarantee that you will get a job, get an interview, or get hired. Employers decide who to interview, offer, or reject. We are not responsible for salary, working conditions, contracts, or disputes between an employer and an employee.
          </p>
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-sm text-amber-800 dark:text-amber-300">
            <ShieldAlert size={18} className="shrink-0 mt-0.5 text-amber-500" />
            <p className="leading-relaxed">
              <strong>Never pay money to get a job.</strong> If an employer asks for payment for a job, training, uniform, or processing before hiring, treat it as a possible scam and report it to Admin.
            </p>
          </div>
        </section>

        {/* 4. Businesses, Products, and Service Ads */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            4. Businesses, Products, and Service Ads
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Businesses and professionals are responsible for their products, services, prices, photos, videos, and descriptions. What you advertise must be real, legal, and available as described.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Online Corporate 2026 does not guarantee customers, sales, or payments. We do not handle payments between buyers and sellers unless we clearly state otherwise. Any agreement, delivery, or payment between a customer and a business is between those two parties.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Do not advertise illegal products or services, stolen goods, counterfeit goods, or services you cannot provide.
          </p>
        </section>

        {/* 5. Community Posts and Events */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            5. Community Posts and Events
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Community posts and events must be respectful, true, and legal. Do not post spam, repeated ads, misleading information, hate speech, harassment, or content that harms others.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Event organizers are responsible for their event details, venue, safety, and any fees. Online Corporate 2026 is not responsible for events created by users.
          </p>
        </section>

        {/* 6. Private Messages and Book Call */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            6. Private Messages and Book Call
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Private messages and Book Call are for connecting about jobs, business, products, and services. Do not use them for harassment, threats, scams, spam, or asking for passwords, PINs, or verification codes.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Be careful before sharing your National ID, bank details, mobile money PIN, home address, or sending money to someone you met on the platform. Calls to publicly posted phone numbers happen outside our platform.
          </p>
        </section>

        {/* 7. Staff Management */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            7. Staff Management
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            A business owner who adds staff by email confirms they have permission to add that person. Staff members are responsible for actions they take under that business account. The business owner is responsible for removing staff who should no longer have access.
          </p>
        </section>

        {/* 8. Prohibited Activities */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            8. Prohibited Activities
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You must not:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            <li>Post fake jobs, fake businesses, fake profiles, or fake reviews and endorsements</li>
            <li>Scam, defraud, or steal from other users</li>
            <li>Harass, threaten, abuse, or discriminate against others</li>
            <li>Post sexual content involving minors, pornographic content, or violent content</li>
            <li>Post illegal, stolen, or counterfeit products</li>
            <li>Collect other users&apos; phone numbers or information for spam</li>
            <li>Hack, damage, overload, or try to break the platform</li>
            <li>Impersonate Online Corporate 2026, Admin, or another user or business</li>
            <li>Use the platform for any illegal activity under Ugandan law</li>
          </ul>
        </section>

        {/* 9. Content You Post */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            9. Content You Post
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You own the photos, videos, CVs, and text you post, but by posting them you give Online Corporate 2026 permission to display them on the platform, in search results, and to promote the platform.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You confirm you have the right to post that content. We may remove content that breaks these Terms.
          </p>
        </section>

        {/* 10. Admin Moderation */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            10. Admin Moderation
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Our Admin and Moderation team may review reported posts, jobs, ads, profiles, and messages, remove content, warn users, suspend accounts, or permanently ban accounts that break these Terms, without prior notice if necessary for safety.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You can report problems or send suggestions through the Suggestion &amp; Feedback area.
          </p>
        </section>

        {/* 11. Fees */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            11. Fees
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            Creating an account and using basic features is currently free unless we clearly state a price. If we introduce paid features in future, we will show the price before you pay. Fees paid for a service already provided are not refundable unless required by law.
          </p>
        </section>

        {/* 12. Disclaimer */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            12. Disclaimer
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            The platform is provided &quot;as is.&quot; We work to keep it online and accurate, but we do not guarantee it will always be available, error-free, or that all user information is true.
          </p>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            To the maximum extent allowed by Ugandan law, Online Corporate 2026, its founders, and team are not liable for losses from jobs, business deals, payments, meetings, events, or interactions between users.
          </p>
        </section>

        {/* 13. Account Suspension and Deletion */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            13. Account Suspension and Deletion
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            You may delete your account at any time. We may suspend or delete accounts that break these Terms, harm other users, or harm the platform. Some public content may remain visible for a short time after deletion for safety or legal reasons.
          </p>
        </section>

        {/* 14. Changes to These Terms */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            14. Changes to These Terms
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            We may update these Terms as the startup grows. We will post the new version here and change the date at the top. Continuing to use the platform after changes means you accept the new Terms.
          </p>
        </section>

        {/* 15. Governing Law */}
        <section className="space-y-2.5">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            15. Governing Law
          </h2>
          <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
            These Terms are governed by the laws of Uganda.
          </p>
        </section>

        {/* 16. Contact Us */}
        <section className="space-y-3 pt-2 border-t border-oc-gold/15">
          <h2 className="text-base sm:text-lg font-serif font-bold text-oc-navy dark:text-oc-gold-light">
            16. Contact Us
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
          </div>
        </section>
      </div>
    </div>
  );
};

interface TermsAndConditionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept?: () => void;
  alreadyAccepted?: boolean;
}

export const TermsAndConditionsModal: React.FC<TermsAndConditionsModalProps> = ({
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
          aria-label="Terms and Conditions - Online Corporate 2026"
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
                <FileText size={18} className="text-oc-gold" />
                <span className="font-serif font-bold text-base">Terms and Conditions</span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-gray-400 hover:text-oc-navy dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close Terms and Conditions"
              >
                <X size={18} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5">
              <TermsAndConditionsContent compact />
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
                  <span>{alreadyAccepted ? 'Accepted' : 'I Agree to Terms & Privacy'}</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

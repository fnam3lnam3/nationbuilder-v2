import { Database, ArrowLeft } from 'lucide-react';

interface DataDisclosureProps {
  onBack: () => void;
}

/**
 * Plain-language summary of what this app does with data today.
 * Written from how the code works; the Privacy Policy and Terms still govern.
 * Update this page whenever data handling changes.
 */
export default function DataDisclosure({ onBack }: DataDisclosureProps) {
  const lastUpdated = 'December 10, 2026';

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-2xl shadow-xl">
          <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-8 py-6 rounded-t-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <Database className="h-8 w-8 text-white" />
                <div>
                  <h1 className="text-2xl font-bold text-white">How we use your data</h1>
                  <p className="text-blue-100 text-sm">Last updated: {lastUpdated}</p>
                </div>
              </div>
              <button onClick={onBack} className="flex items-center space-x-2 text-white hover:text-blue-200 transition-colors">
                <ArrowLeft className="h-5 w-5" />
                <span>Back</span>
              </button>
            </div>
          </div>

          <div className="p-8 text-gray-700 space-y-6">
            <p>
              This is a plain-language summary of what Nationbuilder.pro does with information today. It is not a
              substitute for the <a href="/privacy" className="text-blue-600 hover:text-blue-700">Privacy Policy</a> or the{' '}
              <a href="/terms" className="text-blue-600 hover:text-blue-700">Terms of Service</a>, which control if they differ.
            </p>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">What you give us</h2>
              <ul className="list-disc pl-6 space-y-1">
                <li><strong>Your nation design:</strong> the name you choose and your policy answers. This is what the analysis reads.</li>
                <li><strong>An account, if you make one:</strong> email address, a username, and optionally city, country and age. Accounts are offered only on deployments where they are turned on.</li>
                <li><strong>Saved nations:</strong> stored with your account, or only on your own device if you have no account. You choose whether a saved nation appears on a public leaderboard.</li>
                <li><strong>Payments:</strong> handled by Stripe. We never see or store your card number. We keep your subscription status.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Where your nation design goes</h2>
              <p>
                When you ask for an analysis, your nation design is sent from your browser to our server function, which can
                send it to Anthropic's Claude to write the analysis. When no Claude connection is configured, an offline
                matcher runs instead and nothing is sent to a third party. We do not use your design to build a profile of you.
                Anthropic handles what it receives under its own terms and privacy policy.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">What stays in your browser</h2>
              <ul className="list-disc pl-6 space-y-1">
                <li>A random session code and your chosen input mode, saved in local storage so your work survives a refresh.</li>
                <li>Temporary checkout notes, saved in session storage and cleared when you close the tab.</li>
                <li>Nations saved on your device, if you have not signed in.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">What we do not do</h2>
              <ul className="list-disc pl-6 space-y-1">
                <li>No advertising trackers and no third-party analytics scripts.</li>
                <li>We do not sell your information.</li>
                <li>Our internal usage log is written only to the browser console on your own device. It is not sent to us.</li>
              </ul>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Who else sees technical data</h2>
              <p>
                Our hosting provider, Netlify, and our database provider, Supabase, receive your IP address and
                request details in their own server logs as any host does. Stripe collects what it needs to process payments.
              </p>
            </section>

            <section>
              <h2 className="text-xl font-semibold text-gray-900 mb-2">Your choices</h2>
              <p>
                You can delete saved nations and your account, ask for a copy of your data, or ask us to erase it. Write to{' '}
                <a href="mailto:nationbuilderpro@gmail.com" className="text-blue-600 hover:text-blue-700">nationbuilderpro@gmail.com</a>.
              </p>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useNavigate } from 'react-router-dom';

/**
 * Reusable CTA section for SEO landing pages.
 * Matches CodeSarthi's existing design language.
 *
 * @param {Object} props
 * @param {string} props.heading - CTA heading text
 * @param {string} [props.description] - Optional supporting text
 * @param {string} props.buttonText - CTA button text
 * @param {string} props.to - Navigation target
 * @param {string} [props.variant] - 'dark' | 'light' (default: 'dark')
 */
const CTASection = ({
  heading,
  description,
  buttonText,
  to,
  variant = 'dark',
}) => {
  const navigate = useNavigate();

  const isDark = variant === 'dark';

  return (
    <section
      className={`py-16 px-6 text-center ${
        isDark ? 'bg-theme-bg-primary text-theme-text-primary' : 'bg-gray-100 text-black'
      }`}
    >
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl sm:text-3xl font-bold font-poppins mb-4">
          {heading}
        </h2>

        {description && (
          <p
            className={`text-base sm:text-lg mb-8 ${
              isDark ? 'text-gray-300' : 'text-gray-600'
            }`}
          >
            {description}
          </p>
        )}

        <button
          onClick={() => navigate(to)}
          className={`inline-flex items-center gap-2 px-8 py-3 rounded-full font-semibold font-poppins text-base transition-all duration-300 ${
            isDark
              ? 'bg-white text-black hover:bg-gray-200 hover:scale-105'
              : 'bg-theme-bg-primary text-theme-text-primary hover:bg-gray-800 hover:scale-105'
          }`}
        >
          {buttonText}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="5" y1="12" x2="19" y2="12" />
            <polyline points="12 5 19 12 12 19" />
          </svg>
        </button>
      </div>
    </section>
  );
};

export default CTASection;

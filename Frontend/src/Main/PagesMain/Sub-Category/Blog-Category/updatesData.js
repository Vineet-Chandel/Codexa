/**
 * @typedef {'image' | 'video'} MediaType
 * 
 * @typedef {Object} UpdateMedia
 * @property {MediaType} type
 * @property {string} src
 * @property {string} [poster]
 * @property {string} [alt]
 * @property {string} [caption]
 * 
 * @typedef {Object} UpdateCTA
 * @property {string} label
 * @property {string} href
 * 
 * @typedef {Object} TimelineMilestone
 * @property {string} id
 * @property {string} slug
 * @property {string} date - ISO format YYYY-MM-DD
 * @property {string} label
 * @property {string} title
 * @property {string} [summary]
 * @property {string} [description]
 * @property {UpdateMedia[]} media
 * @property {string[]} [tags]
 * @property {boolean} [featured]
 */

/** @type {TimelineMilestone[]} */
export const updatesData = [
  {
    id: "discussion-interaction",
    slug: "discussion-interaction",
    date: "2025-10-18",
    label: "FOUNDATION",
    title: "CodeSarthi Discussion Interaction",
    summary: "This was one of the earliest major interaction layers of CodeSarthi.",
    description: "Users could begin interacting with each other directly through text-based communication. The initial interaction system included sending interaction requests, accepting/handling requests, text-based conversations, blocking users, and basic user-to-user interaction controls. This milestone represents the beginning of CodeSarthi becoming more than a simple platform and starting to become an actual collaborative ecosystem.",
    media: [
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187026/e538deb4-417e-4e40-b99c-b33bae68600b.png",
        alt: "CodeSarthi discussion interface"
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187079/Screenshot_2026-08-31_at_8.07.51_PM_drzjpa.png",
        alt: "CodeSarthi connected developer interface"
      }
    ],
  },
  {
    id: "project-management",
    slug: "project-management",
    date: "2025-12-12",
    label: "MAJOR EVOLUTION",
    title: "Project Management Becomes the Backbone",
    summary: "CodeSarthi expanded beyond interaction and introduced project management.",
    description: "Project management became one of the central foundations of the platform. The system began giving users a structured way to organize and monitor their projects instead of simply communicating about them. This milestone communicated that CodeSarthi was becoming a platform for building, not just connecting.",
    media: [
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187175/Screenshot_2026-08-31_at_8.09.27_PM_jd0uuo.png",
        alt: "CodeSarthi Team management interface"
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187259/Screenshot_2026-08-31_at_8.10.54_PM_kfqxsm.png",
        alt: "CodeSarthi project management workflow"
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187321/Screenshot_2026-08-31_at_8.11.55_PM_x9dvnp.png",
        alt: "CodeSarthi project issue management workflow"
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187378/Screenshot_2026-08-31_at_8.12.51_PM_cy18fg.png",
        alt: "CodeSarthi verification of issue workflow"
      }
    ],
  },
  {
    id: "interview-segment",
    slug: "interview-segment",
    date: "2026-02-08",
    label: "NEW SEGMENT",
    title: "The Interview Segment",
    summary: "CodeSarthi expanded into interviews, introducing another major segment to the ecosystem.",
    description: "The platform was no longer centered around only project interaction and management. This evolution introduced a dedicated space for interview-related experiences and made CodeSarthi broader as a technology platform.",
    media: [
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187467/Screenshot_2026-08-31_at_8.14.21_PM_azkjbi.png",
        alt: "CodeSarthi interview segment"
      },
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187638/Screenshot_2026-08-31_at_8.17.12_PM_xsqkr9.png",
        alt: "Why Interview Arena Wins"
      }
    ],
  },
  {
    id: "toolkit",
    slug: "toolkit",
    date: "2026-04-21",
    label: "EXPANSION",
    title: "Introducing the Toolkit",
    summary: "CodeSarthi continued expanding by introducing the Toolkit segment.",
    description: "The platform was evolving into a collection of focused utilities and experiences designed to help users work more effectively. This milestone communicated that CodeSarthi was no longer just a single-purpose product. It was becoming an ecosystem of interconnected tools and workflows.",
    media: [
      {
        type: "image",
        src: "https://res.cloudinary.com/dj0ivep44/image/upload/v1788187725/Screenshot_2026-08-31_at_8.18.33_PM_cprnvk.png",
        alt: "CodeSarthi Toolkit segment"
      }
    ],
  },
  {
    id: "project-intelligence",
    slug: "project-intelligence",
    date: "2026-08-31",
    label: "TODAY · MAJOR EVOLUTION",
    title: "Project Management Evolves Into Project Intelligence",
    summary: "CodeSarthi doesn't just monitor the project anymore. It understands what is happening inside it.",
    description: "Previously, CodeSarthi's project management experience was primarily focused on monitoring projects. Now it goes much further. CodeSarthi can go beyond simply showing what is happening inside a project. It can help analyze project issues, errors, potential problems, project-level signals, development activity, operational patterns, and areas that require attention.",
    featured: true,
    media: [
       // Left blank for now as requested, assuming the user might want a primary image here in the future
       // or if not specified in the prompt explicitly, we provide an empty array or a placeholder
       // The prompt said: "LATEST MILESTONE VISUAL TREATMENT... large image/video...". I will add a high quality placeholder just in case, but they didn't provide a URL for it.
       // Actually, the prompt says "large image/video", but no specific URL was given for milestone 05. I'll provide an empty media array for now, or just leave it empty.
       {
         type: "image",
         src: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?q=80&w=2970&auto=format&fit=crop",
         alt: "Project Intelligence Dashboard"
       }
    ],
  }
];

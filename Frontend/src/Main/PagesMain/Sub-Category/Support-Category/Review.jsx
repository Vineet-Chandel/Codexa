import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Nav from '../../../Nav';
import { GraduationCap, Code2, Rocket, Presentation, Search, Users, Star, ArrowRight, ArrowLeft, CheckCircle, Loader2, AlertCircle } from 'lucide-react';
import axios from 'axios';
import BASE_URL from '../../../../Pages/auth/baseURL';
import SEO from '@/seo/SEO';
import seoConfig from '@/seo/seoConfig';
import CustomSelect from '@/components/ui/CustomSelect';
import { CodexaMark } from '@/components/CodexaBrand';


// ─── DATA ────────────────────────────────────────────────────────────────────

const SCENERY_IMAGES = [
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896221/c7dd29da-98ea-40b6-9eb3-2f15916ba73d.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896222/24640c4f-3cf8-4a03-b81e-dda4fb6339a0.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896233/f3a9e463-c0e5-481d-9488-5cff6d51e11a.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896244/571901be-c05c-4a97-a928-69d1a45bb5c7.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896256/2e2b60b6-a7cd-405c-9fc8-0bf4378bf38b.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896272/81609988-2bbc-4df4-9e4c-484145cd3a32.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896289/9c416990-9e63-41df-8f42-e783c444e533.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896300/3a2ab82b-1000-4b1e-8c47-1cfd9d9c71ae.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896309/ff3e50ef-a48c-4a36-a361-6d9205e48efd.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896320/9fd2fa96-140c-45e0-82aa-5c83e1fd40a8.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787896336/8f1492ea-e700-442b-b92b-82cf20849ca6.png",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898947/1ac8a49927d90e30185e6abec3057bf1_seuptj.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898947/3f04759fdd180b44aa917e6931d2b099_f9hjdq.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898948/5d66907499b617d55dcddba21ad42868_qz8aod.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898948/5d7dd7b0abfb56ebf09772fea8a735de_xbb7hp.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898949/7e6607cf7ed27de7e00fef6db1f7bf30_gl6vxy.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898950/9b205203c210a203ce363e022b59780e_c9wmp8.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898951/9ce6c8e368fedac11678ddaad2d5ac0d_vadyam.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898951/0027a268f0ea0047dfe71261bd67a434_iard0q.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898952/88d8c3ad22f03b96d475c044e3782ab0_qoww04.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898953/466cab2539bb25143755834c605dc74e_usrgxr.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898954/20171b2c3183fafbeff3d577945c1343_dr2or0.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898955/409385c0202f754c9f53be32c2dab16b_ag1mjn.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898956/957944d392d7169d9ed128d526abc4e3_oewncx.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898957/a9b2d6f22ac49377b778aab40d3280af_ojgyvx.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898958/a570d4d965d791c36cec0164d30e7bb3_o8umoh.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898959/bce2351854829d1dd9dbf162896a8b82_agvxed.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898960/c42274afbd0b523a8424235f4a29b47e_dt6kai.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898961/ebf18367e5a6fc9204bbc0837a6e728b_kuckk6.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898963/f4310e2525b3150db9ec03b85d45096e_ymal5z.jpg",
    "https://res.cloudinary.com/dj0ivep44/image/upload/v1787898963/f53f1595361fc71fb4e7dfb3df5d6c8a_npntyl.jpg"
];

const USER_ROLES = [
    { id: 'student', icon: <GraduationCap size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Student', desc: 'Currently enrolled' },
    { id: 'developer', icon: <Code2 size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Developer', desc: 'Working professional' },
    { id: 'founder', icon: <Rocket size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Founder', desc: 'Building a startup' },
    { id: 'educator', icon: <Presentation size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Educator', desc: 'Teaching / mentoring' },
    { id: 'jobseeker', icon: <Search size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Job seeker', desc: 'Actively applying' },
    { id: 'teamlead', icon: <Users size={28} className="mb-4 text-white group-hover:scale-110 transition-transform duration-300" strokeWidth={1.5} />, label: 'Team lead', desc: 'Managing a team' },
];

const EXP_LEVELS = ['Beginner (0–1 yr)', 'Junior (1–3 yrs)', 'Mid-level (3–5 yrs)', 'Senior (5+ yrs)'];
const DURATION_OPTIONS = ['Less than a week', '1–4 weeks', '1–3 months', '3–6 months', '6+ months'];

const FEATURE_RATINGS = [
    { key: 'msg', label: 'Messaging & real-time collaboration', sub: 'Integrated chat, channels, and media sharing' },
    { key: 'vid', label: 'Voice & video calls', sub: 'Built-in meetings and huddles' },
    { key: 'res', label: 'AI resume engine', sub: 'Resume generation, ATS-readiness, role adaptation' },
    { key: 'sch', label: 'Smart scheduler & task management', sub: 'Projects, teams, personal workspace, leader dashboard' },
    { key: 'tws', label: 'Team workspace & collaboration', sub: 'Shared spaces, contribution tracking, productivity insights' },
    { key: 'ov', label: 'Overall platform experience', sub: 'How the whole ecosystem feels together' },
];

const FEATURE_TAGS = [
    'Messaging', 'Voice calls', 'Video meetings', 'AI resume', 'Resume templates',
    'ATS checker', 'Smart scheduler', 'Personal workspace', 'Team projects',
    'Leader dashboard', 'Media sharing', 'Productivity analytics',
];

const REPLACE_OPTIONS = ['Yes — completely', 'Partially — for some workflows', 'Not yet — needs more features', 'No — I prefer my current setup'];
const DISCOVER_OPTIONS = ['College / university', 'Friend or colleague', 'Twitter / X', 'LinkedIn', 'GitHub', 'Product Hunt', 'Search engine', 'Other'];

const STEP_PROGRESS = [0, 25, 50, 75, 100];

// ─── REUSABLE TAILWIND CLASSES ────────────────────────────────────────────────

const TW = {
    sectionLabel: "text-[12px] font-bold tracking-[0.2em] uppercase text-white/40 mb-4 block",
    fieldLabel: "block text-[14px] font-medium text-white mb-2",
    input: "w-full bg-[#0a0a0a] rounded-2xl px-5 py-4 text-[15px] text-white outline-none border border-transparent focus:border-white/20 transition-all placeholder:text-white/20",
    primaryBtn: "flex-1 flex items-center justify-center gap-2 bg-[#0a0a0a] hover:bg-white text-white hover:text-black border border-transparent hover:border-white disabled:opacity-40 disabled:hover:bg-[#0a0a0a] disabled:hover:text-white disabled:cursor-not-allowed rounded-2xl py-4 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]",
    backBtn: "flex-[0_0_120px] flex items-center justify-center gap-2 bg-[#0a0a0a] hover:bg-white hover:text-black text-white rounded-2xl py-4 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]",
};

// ─── STEP COMPONENTS ─────────────────────────────────────────────────────────

function Step1({ data, onChange, role, onRole, onNext }) {
    const { name, email, github, linkedin, expLevel, duration } = data;
    const canContinue = name.trim() && email.trim() && role;

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>About you</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                <div>
                    <label className={TW.fieldLabel}>Full name <span className="text-white/20 font-normal ml-1">(required)</span></label>
                    <input type="text" className={TW.input} value={name} onChange={e => onChange('name', e.target.value)} placeholder="Your name" />
                </div>
                <div>
                    <label className={TW.fieldLabel}>Email <span className="text-white/20 font-normal ml-1">(required)</span></label>
                    <input type="email" className={TW.input} value={email} onChange={e => onChange('email', e.target.value)} placeholder="you@example.com" />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
                <div>
                    <label className={TW.fieldLabel}>GitHub URL <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input type="text" className={TW.input} value={github} onChange={e => onChange('github', e.target.value)} placeholder="github.com/handle" />
                </div>
                <div>
                    <label className={TW.fieldLabel}>LinkedIn URL <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <input type="text" className={TW.input} value={linkedin} onChange={e => onChange('linkedin', e.target.value)} placeholder="linkedin.com/in/handle" />
                </div>
            </div>

            <p className={TW.sectionLabel}>What best describes you?</p>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-10">
                {USER_ROLES.map(r => (
                    <button
                        key={r.id}
                        onClick={() => onRole(r.id)}
                        className={`group p-6 rounded-3xl text-left transition-all duration-300 ${role === r.id
                            ? 'bg-white text-black scale-[0.98]'
                            : 'bg-[#0a0a0a] text-white hover:bg-[#111111]'
                            }`}
                    >
                        <div className={`mb-4 transition-colors ${role === r.id ? 'text-black' : 'text-white'}`}>
                            {React.cloneElement(r.icon, { className: `group-hover:scale-110 transition-transform duration-300 ${role === r.id ? 'text-black' : 'text-white'}` })}
                        </div>
                        <div className="text-[15px] font-bold mb-1">{r.label}</div>
                        <div className={`text-[13px] ${role === r.id ? 'text-black/60' : 'text-white/40'}`}>{r.desc}</div>
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-10">
                <div>
                    <label className={TW.fieldLabel}>Experience level <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <CustomSelect className={`${TW.input} appearance-none cursor-pointer text-white/70`} value={expLevel} onChange={e => onChange('expLevel', e.target.value)}>
                        <option value="" className="bg-black">Select…</option>
                        {EXP_LEVELS.map(o => <option key={o} className="bg-black">{o}</option>)}
                    </CustomSelect>
                </div>
                <div>
                    <label className={TW.fieldLabel}>Time using CodeSarthi <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                    <CustomSelect className={`${TW.input} appearance-none cursor-pointer text-white/70`} value={duration} onChange={e => onChange('duration', e.target.value)}>
                        <option value="" className="bg-black">Select…</option>
                        {DURATION_OPTIONS.map(o => <option key={o} className="bg-black">{o}</option>)}
                    </CustomSelect>
                </div>
            </div>

            <button
                onClick={onNext}
                disabled={!canContinue}
                className={`${TW.primaryBtn} w-full`}
            >
                Continue <ArrowRight size={18} />
            </button>
        </div>
    );
}

function Step2({ ratings, onRate, nps, onNps, onBack, onNext }) {
    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>Feature ratings</p>
            <p className="text-[14px] text-white/50 mb-8 font-medium">Rate each core feature. Skip any you haven't used yet.</p>

            <div className="bg-[#0a0a0a] rounded-3xl p-2 mb-10">
                {FEATURE_RATINGS.map((dim, i) => (
                    <div key={dim.key} className={`p-5 flex items-center justify-between ${i < FEATURE_RATINGS.length - 1 ? 'border-b border-white/5' : ''}`}>
                        <div>
                            <div className="text-[15px] font-bold text-white mb-1">{dim.label}</div>
                            <div className="text-[13px] text-white/40">{dim.sub}</div>
                        </div>
                        <div className="flex gap-2">
                            {[1, 2, 3, 4, 5].map(v => {
                                const rating = ratings[dim.key] || 0;
                                return (
                                    <button
                                        key={v}
                                        onClick={() => onRate(dim.key, v)}
                                        className={`transition-all duration-300 hover:scale-110 ${v <= rating ? 'text-white scale-110' : 'text-white/10 hover:text-white/40'
                                            }`}
                                    >
                                        <Star size={24} fill={v <= rating ? "currentColor" : "none"} strokeWidth={1.5} />
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>

            <p className={TW.sectionLabel}>NPS — How likely are you to recommend CodeSarthi?</p>
            <div className="flex flex-wrap md:flex-nowrap gap-2 mb-3">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(v => (
                    <button
                        key={v}
                        onClick={() => onNps(v)}
                        className={`flex-1 min-w-[40px] h-12 rounded-xl text-[15px] font-bold transition-all duration-300 ${nps === v
                            ? 'bg-white text-black scale-105'
                            : 'bg-[#0a0a0a] text-white/50 hover:bg-[#111111] hover:text-white'
                            }`}
                    >
                        {v}
                    </button>
                ))}
            </div>
            <div className="flex justify-between text-[13px] font-medium text-white/40 mb-10">
                <span>Not likely</span>
                <span>Extremely likely</span>
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button onClick={onNext} className={TW.primaryBtn}>Continue <ArrowRight size={18} /></button>
            </div>
        </div>
    );
}

function Step3({ data, onChange, tags, onToggleTag, onBack, onNext }) {
    const { reviewText, best, better, replace } = data;
    const canContinue = reviewText.trim().length >= 40;

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>Your written review</p>

            <div className="mb-6">
                <label className={TW.fieldLabel}>
                    Overall review <span className="text-white/20 font-normal ml-1">(required — min 40 chars)</span>
                </label>
                <textarea
                    value={reviewText}
                    onChange={e => onChange('reviewText', e.target.value)}
                    placeholder="How has CodeSarthi changed the way you work? Be specific..."
                    maxLength={2000}
                    rows={5}
                    className={`${TW.input} resize-none min-h-[120px]`}
                />
                <p className="text-[12px] text-white/20 text-right mt-2 font-medium">
                    {reviewText.length} / 2000
                </p>
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Best thing about CodeSarthi <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <textarea
                    value={best}
                    onChange={e => onChange('best', e.target.value)}
                    maxLength={1000}
                    rows={3}
                    className={`${TW.input} resize-none`}
                />
            </div>

            <div className="mb-8">
                <label className={TW.fieldLabel}>What could be better? <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <textarea
                    value={better}
                    onChange={e => onChange('better', e.target.value)}
                    maxLength={1000}
                    rows={3}
                    className={`${TW.input} resize-none`}
                />
            </div>

            <p className={TW.sectionLabel}>Which features have you used?</p>
            <div className="flex flex-wrap gap-2 mb-10">
                {FEATURE_TAGS.map(tag => (
                    <button
                        key={tag}
                        onClick={() => onToggleTag(tag)}
                        className={`px-5 py-2.5 rounded-full text-[13px] font-bold transition-all duration-300 ${tags.includes(tag)
                            ? 'bg-white text-black'
                            : 'bg-[#0a0a0a] text-white/50 hover:bg-[#111111] hover:text-white'
                            }`}
                    >
                        {tag}
                    </button>
                ))}
            </div>

            <div className="mb-10">
                <label className={TW.fieldLabel}>Would you replace your current tools with CodeSarthi?</label>
                <CustomSelect className={`${TW.input} appearance-none cursor-pointer text-white/70`} value={replace} onChange={e => onChange('replace', e.target.value)}>
                    <option value="" className="bg-black">Select…</option>
                    {REPLACE_OPTIONS.map(o => <option key={o} className="bg-black">{o}</option>)}
                </CustomSelect>
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button
                    onClick={onNext}
                    disabled={!canContinue}
                    className={TW.primaryBtn}
                >
                    Continue <ArrowRight size={18} />
                </button>
            </div>
        </div>
    );
}

function Step4({ data, onChange, publishAllowed, onTogglePublish, onBack, onSubmit, isSubmitting }) {
    const { attrName, discover, extra } = data;

    return (
        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={TW.sectionLabel}>Publishing preferences</p>

            <div
                onClick={onTogglePublish}
                className="bg-[#0a0a0a] rounded-3xl p-6 mb-8 cursor-pointer hover:bg-[#111111] transition-all flex items-center gap-5"
            >
                <div className={`w-14 h-8 rounded-full relative transition-all duration-300 ${publishAllowed ? 'bg-white' : 'bg-white/10'}`}>
                    <div className={`absolute top-1 w-6 h-6 rounded-full transition-all duration-300 ${publishAllowed ? 'left-7 bg-black' : 'left-1 bg-white/40'}`} />
                </div>
                <div>
                    <div className="text-[15px] font-bold text-white mb-1">Allow CodeSarthi to publish this review</div>
                    <div className="text-[13px] text-white/40">Your name and review may appear on the website.</div>
                </div>
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>Attribution display name <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <input
                    type="text"
                    value={attrName}
                    onChange={e => onChange('attrName', e.target.value)}
                    placeholder="How should we attribute this review?"
                    className={TW.input}
                />
            </div>

            <div className="mb-6">
                <label className={TW.fieldLabel}>How did you discover CodeSarthi? <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <CustomSelect className={`${TW.input} appearance-none cursor-pointer text-white/70`} value={discover} onChange={e => onChange('discover', e.target.value)}>
                    <option value="" className="bg-black">Select…</option>
                    {DISCOVER_OPTIONS.map(o => <option key={o} className="bg-black">{o}</option>)}
                </CustomSelect>
            </div>

            <div className="mb-10">
                <label className={TW.fieldLabel}>Anything else? <span className="text-white/20 font-normal ml-1">(optional)</span></label>
                <textarea
                    value={extra}
                    onChange={e => onChange('extra', e.target.value)}
                    rows={3}
                    className={`${TW.input} resize-none`}
                />
            </div>

            <div className="flex gap-3">
                <button onClick={onBack} disabled={isSubmitting} className={TW.backBtn}><ArrowLeft size={18} /> Back</button>
                <button onClick={onSubmit} disabled={isSubmitting} className={TW.primaryBtn}>
                    {isSubmitting ? (
                        <><Loader2 size={18} className="animate-spin" /> Submitting...</>
                    ) : (
                        <>Submit Review <CheckCircle size={18} /></>
                    )}
                </button>
            </div>
        </div>
    );
}

function SuccessScreen({ onReset }) {
    return (
        <div className="text-center py-24 px-5 animate-in fade-in zoom-in-95 duration-700">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-full mb-8">
                <CheckCircle size={40} className="text-black" />
            </div>
            <h2 className="text-[40px] font-bold text-white mb-4 tracking-tight leading-none">
                Review submitted.
            </h2>
            <p className="text-[16px] text-white/50 leading-relaxed max-w-[380px] mx-auto mb-10 font-medium">
                Thank you for your thoughtful review. Honest feedback from our community helps build the ultimate platform for developers.
            </p>
            <button
                onClick={onReset}
                className={`${TW.primaryBtn} max-w-[240px] mx-auto`}
            >
                Submit another <ArrowRight size={18} />
            </button>
        </div>
    );
}

function Scenery() {
    const [bgImage, setBgImage] = React.useState('');

    React.useEffect(() => {
        const randomIndex = Math.floor(Math.random() * SCENERY_IMAGES.length);
        setBgImage(SCENERY_IMAGES[randomIndex]);
    }, []);

    return (
        <div className="hidden lg:block fixed left-0 top-0 w-[45%] h-screen bg-[#050505] border-r border-white/5 overflow-hidden z-0">
            {bgImage && (
                <img
                    src={bgImage}
                    alt="CodeSarthi"
                    className="absolute inset-0 w-full h-full object-cover opacity-80 animate-in fade-in duration-1000"
                />
            )}

            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/20 to-black/90 z-10 pointer-events-none" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent z-10 pointer-events-none" />

            <div className="absolute bottom-12 left-12 z-20">
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-14 h-14 rounded-2xl flex items-center justify-center shadow-2xl overflow-hidden backdrop-blur-sm p-2 text-white">
                        <CodexaMark className="w-full h-full" />
                    </div>
                    <h2 className="text-[36px] font-bold text-white tracking-tight leading-none">CodeSarthi</h2>
                </div>

            </div>
        </div>
    );
}

function ErrorModal({ error, onClose }) {
    if (!error) return null;
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
            <div className="bg-[#0a0a0a] border border-red-500/30 rounded-3xl p-6 max-w-[400px] w-full shadow-2xl animate-in zoom-in-95 duration-300">
                <div className="flex items-center gap-4 mb-5">
                    <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center shrink-0">
                        <AlertCircle size={24} className="text-red-500" />
                    </div>
                    <div>
                        <h3 className="text-[18px] font-bold text-white mb-1">Submission Failed</h3>
                        <p className="text-[14px] text-white/60 leading-relaxed">{error}</p>
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className="w-full bg-[#111111] hover:bg-white text-white hover:text-black rounded-2xl py-3.5 text-[15px] font-bold transition-all duration-300 active:scale-[0.98]"
                >
                    Dismiss
                </button>
            </div>
        </div>
    );
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────────

const Review = () => {
    const navigate = useNavigate();
    const [step, setStep] = useState(1);
    const [submitted, setSubmitted] = useState(false);
    const [visible, setVisible] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');

    // Form State
    const [profile, setProfile] = useState({ name: '', email: '', github: '', linkedin: '', expLevel: '', duration: '' });
    const [role, setRole] = useState(null);
    const [ratings, setRatings] = useState({ msg: 0, vid: 0, res: 0, sch: 0, tws: 0, ov: 0 });
    const [nps, setNps] = useState(null);
    const [review, setReview] = useState({ reviewText: '', best: '', better: '', replace: '' });
    const [usedTags, setUsedTags] = useState([]);
    const [publish, setPublish] = useState({ attrName: '', discover: '', extra: '' });
    const [pubAllow, setPubAllow] = useState(false);

    useEffect(() => {
        window.scrollTo(0, 0);
        const t = setTimeout(() => setVisible(true), 100);
        return () => clearTimeout(t);
    }, []);

    const handleProfileChange = (key, val) => setProfile(prev => ({ ...prev, [key]: val }));
    const handleReviewChange = (key, val) => setReview(prev => ({ ...prev, [key]: val }));
    const handlePublishChange = (key, val) => setPublish(prev => ({ ...prev, [key]: val }));
    const handleRatingChange = (key, val) => setRatings(prev => ({ ...prev, [key]: val }));

    const toggleTag = (tag) => {
        setUsedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]);
    };

    const handleSubmit = async () => {
        setIsSubmitting(true);
        try {
            await axios.post(
                `${BASE_URL}/create-review`,
                {
                    name: profile.name,
                    email: profile.email,
                    github: profile.github,
                    linkedin: profile.linkedin,
                    expLevel: profile.expLevel,
                    duration: profile.duration,
                    role: role,
                    msg: parseInt(ratings.msg) || 0,
                    ov: parseInt(ratings.ov) || 0,
                    res: parseInt(ratings.res) || 0,
                    sch: parseInt(ratings.sch) || 0,
                    tws: parseInt(ratings.tws) || 0,
                    vid: parseInt(ratings.vid) || 0,
                    nps: parseInt(nps) || 0,
                    best: review.best,
                    better: review.better,
                    replace: review.replace,
                    reviewText: review.reviewText,
                    usedTags: usedTags,
                    attrName: publish.attrName,
                    discover: publish.discover,
                    extra: publish.extra,
                    pubAllow: pubAllow,
                },
                { withCredentials: true }
            );

            window.scrollTo(0, 0);
            setSubmitted(true);
        } catch (error) {
            console.error("Error submitting review:", error);
            setSubmitError(error.response?.data?.message || "Failed to submit review. Please try again.");
        } finally {
            setIsSubmitting(false);
        }
    };

    const resetForm = () => {
        setStep(1); setSubmitted(false);
        setProfile({ name: '', email: '', github: '', linkedin: '', expLevel: '', duration: '' });
        setRole(null); setRatings({ msg: 0, vid: 0, res: 0, sch: 0, tws: 0, ov: 0 });
        setNps(null); setReview({ reviewText: '', best: '', better: '', replace: '' });
        setUsedTags([]); setPublish({ attrName: '', discover: '', extra: '' }); setPubAllow(false);
        setSubmitError('');
    };

    return (
        <div className="min-h-screen w-full bg-black relative font-sans selection:bg-white selection:text-black">
            <SEO {...seoConfig.review} />
            <Nav />
            <Scenery />

            <div className="relative z-10 w-full lg:w-[55%] lg:ml-[45%] flex flex-col min-h-screen">
                <div className="flex-1 w-full max-w-[700px] mx-auto px-6 pt-32 pb-40">
                    {/* Header */}
                    <div className={`transition-all duration-1000 ease-out mb-12 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8'}`}>
                        <h1 className="text-[56px] md:text-[72px] font-black text-white leading-[1.1] tracking-tight mb-5">
                            Review.
                        </h1>
                        <p className="text-[18px] text-white/50 font-medium leading-relaxed max-w-[500px]">
                            Your experience shapes the platform. Tell us how CodeSarthi is working for you.
                        </p>
                    </div>

                    {/* Form Container */}
                    <div className={`transition-all duration-1000 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-10'}`}>
                        {!submitted ? (
                            <>
                                {/* Progress */}
                                <div className="flex items-center gap-4 mb-8">
                                    <div className="flex-1 h-[4px] bg-[#0a0a0a] rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-white transition-all duration-700 ease-out"
                                            style={{ width: `${STEP_PROGRESS[step]}%` }}
                                        />
                                    </div>
                                    <span className="text-[12px] font-bold tracking-widest uppercase text-white/40">
                                        Step {step}/4
                                    </span>
                                </div>

                                {/* Active Step */}
                                <div className="min-h-[400px]">
                                    {step === 1 && <Step1 data={profile} onChange={handleProfileChange} role={role} onRole={setRole} onNext={() => setStep(2)} />}
                                    {step === 2 && <Step2 ratings={ratings} onRate={handleRatingChange} nps={nps} onNps={setNps} onBack={() => setStep(1)} onNext={() => setStep(3)} />}
                                    {step === 3 && <Step3 data={review} onChange={handleReviewChange} tags={usedTags} onToggleTag={toggleTag} onBack={() => setStep(2)} onNext={() => setStep(4)} />}
                                    {step === 4 && <Step4 data={publish} onChange={handlePublishChange} publishAllowed={pubAllow} onTogglePublish={() => setPubAllow(!pubAllow)} onBack={() => setStep(3)} onSubmit={handleSubmit} isSubmitting={isSubmitting} />}
                                </div>
                            </>
                        ) : (
                            <SuccessScreen onReset={resetForm} />
                        )}
                    </div>
                </div>

                <ErrorModal error={submitError} onClose={() => setSubmitError('')} />
            </div>
        </div>
    );
};

export default Review;
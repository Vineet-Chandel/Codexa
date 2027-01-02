


import { useState, useEffect } from "react";

import Preloader from "./preloader";
import Footer from "./Footer";
import ContentFirst from "./ContentFirst";
import ContentSecond from "./ContentSecond";
import ContentThird from "./ContentThird";

import Devs from "./Devs";
import Main2 from "./Main2";
import Lines2 from "./Lines2";
import FullScreenImage from "./FullScreenImage";
import SecondLanding from "./SecondLanding";
import { useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";
import BASE_URL from "@/Pages/auth/baseURL";
import axios from "axios";
import { addUser, removeUser } from "@/utils/userSlice";
import { extractProfileUser } from "./OpenCodexaButton";
import ContentSecond2 from "./ContentSecond2";
import Third from "./Third";
import Ropes from "./Ropes";
import DashboardBento from "./DashboardBento";
import GoalTrackerBento from "./GoalTrackerBento";
import ProjectManagerBento, { TeamProductivitySection } from "./ProjectManagerBento";
import { CodexaMark } from "@/components/CodexaBrand";
import SEO from "@/seo/SEO";
import seoConfig from "@/seo/seoConfig";
import { organizationSchema, websiteSchema, softwareApplicationSchema, webPageSchema } from "@/seo/structuredData";

const Hero = () => {
    const dispatch = useDispatch();
    const reduxUser = useSelector((state) => state.user?.user);
    const initialUser = extractProfileUser(reduxUser);

    const [ctaData, setCtaData] = useState(initialUser ? "Open CodeSarthi" : "Sign Up");
    const [currentUser, setCurrentUser] = useState(initialUser);
    useEffect(() => {
        const controller = new AbortController();

        const checkAuth = async () => {
            try {
                const res = await axios.get(
                    `${BASE_URL}/profile/me`,
                    {
                        withCredentials: true,
                        signal: controller.signal,
                    }
                );

                if (res.data?.success) {
                    const profile = extractProfileUser(res.data);
                    setCtaData("Open CodeSarthi");
                    setCurrentUser(profile);
                    dispatch(addUser(res.data));
                } else {
                    setCtaData("Sign Up");
                    setCurrentUser(null);
                }
            } catch (err) {
                if (axios.isCancel(err) || err.code === "ERR_CANCELED") return;
                if (err.response?.status === 401) {
                    setCtaData("Sign Up");
                    setCurrentUser(null);
                    dispatch(removeUser());
                }
            }
        };

        checkAuth();

        return () => controller.abort();
    }, [dispatch]);
    const [loading, setLoading] = useState(true);

    // ✅ Run once
    useEffect(() => {
        const timer = setTimeout(() => {
            setLoading(false);
        }, 2000);

        return () => clearTimeout(timer);
    }, []);


    useEffect(() => {
        if (loading) {
            document.body.style.overflow = "hidden";
            document.documentElement.style.overflow = "hidden"; // mobile fix
        } else {
            document.body.style.overflow = "";
            document.documentElement.style.overflow = "";
        }

        return () => {
            document.body.style.overflow = "";
            document.documentElement.style.overflow = "";
        };
    }, [loading]);

    return (
        <div className="h-screen bg-black text-white font-display overflow-y-auto scrollbar-none">
            <SEO
                {...seoConfig.home}
                structuredData={[
                    organizationSchema(),
                    websiteSchema(),
                    softwareApplicationSchema(),
                    webPageSchema({
                        name: seoConfig.home.title,
                        description: seoConfig.home.description,
                        url: 'https://codexa.in/',
                    }),
                ]}
            />
            {loading && <Preloader />}


            <div className="relative w-full overflow-x-clip bg-black bg-[linear-gradient(rgba(255,255,255,.09)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.09)_1px,transparent_1px)] bg-[size:90px_90px]">
                <Main2 ctaData={ctaData} user={currentUser} preloaderDone={!loading} />

                <ContentFirst />

                <SecondLanding />
                <TeamProductivitySection />
                <FullScreenImage />
                <DashboardBento />

                <GoalTrackerBento />
                <ProjectManagerBento />

                <Third />
                {/* <ContentSecond /> */}



                <ContentSecond2 />

                <Lines2 />
                <Devs />
                <Ropes />

                <ContentThird />
                <Footer user={currentUser} />

                <section
                    aria-label="CodeSarthi"
                    className="w-full bg-transparent px-2 sm:px-4 pt-6 sm:pt-10 pb-8 sm:pb-12 flex items-center justify-center overflow-x-clip select-none"
                >
                    <div className="inline-flex items-baseline justify-center whitespace-nowrap text-white text-[clamp(2.4rem,16.5vw,24rem)] leading-none">
                        <CodexaMark className="shrink-0 h-[0.84em] w-auto translate-y-[0.015em]" />
                        <span className="sr-only">C</span>
                        <span className="font-wordmark italic font-bold leading-none tracking-[-0.025em] ml-[0.03em] pb-[0.06em]">
                            odeSarthi
                        </span>
                    </div>
                </section>
            </div>






            {/*  */}


            {/* <ContentThird /> */}


        </div>
    );
};

export default Hero;
import React from "react";
import { useNavigate } from "react-router-dom";

const Third = () => {
    const Navigate = useNavigate()
    return (
        <section
            className="relative overflow-hidden bg-transparent py-12 lg:py-24"
        >
            <div className="max-w-[1700px] mx-auto px-2 sm:px-6 lg:px-16">

                {/* Heading Block */}
                <div className="flex flex-col items-start overflow-hidden">

                    {/* Line 1 — filled white box */}
                    <h1 className="
                        inline-block bg-white px-3 sm:px-5 py-1 sm:py-2
                        uppercase leading-none text-black font-zentry tracking-[0.2rem] sm:tracking-[0.3rem]
                        text-[clamp(2.5rem,10vw,10.625rem)]
                    ">
                        MORE COLLAB
                    </h1>

                    {/* Line 2 — offset right, overlapping upward */}
                    <h1 className="
                        uppercase leading-none text-white font-zentry tracking-[0.2rem] sm:tracking-[0.3rem] font-black
                        text-[clamp(2.5rem,10vw,10.625rem)]
                        self-end
mt-2 sm:mt-0
                    ">
                        LESS WRECK
                    </h1>

                </div>

                {/* Bottom CTA row */}
                <div className="mt-10 lg:mt-16 flex flex-row justify-between items-start lg:items-end gap-2 lg:gap-10">

                    <div className="space-y-1">
                        <p className="text-white font-semibold leading-tight font-poppins text-[0.8rem] sm:text-[1.5rem] md:text-[1.8rem] lg:text-[2rem]" >
                            Access the full platform for free.
                        </p>
                        <p className="text-zinc-300 font-semibold leading-tight font-poppins text-[0.8rem] sm:text-[1.5rem] md:text-[1.8rem] lg:text-[2rem]" >
                            No credit card required.
                        </p>
                    </div>

                    <button onClick={() => Navigate("/login")} className="
                        shrink-0 bg-white text-black rounded-full
                       px-3 sm:px-4  xl:px-8 sm:px-12 py-2 sm:py-4 sm:py-6
                        text-sm md:text-base lg:text-lg xl:text-xl font-medium
                        hover:scale-105 hover:bg-zinc-200 duration-300
                    ">
                        Get Started Free
                    </button>

                </div>
            </div>
        </section>
    );
};

export default Third;
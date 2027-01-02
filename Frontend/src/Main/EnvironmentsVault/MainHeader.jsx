import React from 'react'
import { useNavigate } from 'react-router-dom';


const Data = {
    titleStart: "",
    titleHighlight: "Still sharing sensitive environment variables across messaging platforms?",

    description: "Developers and teams often share environment variables, API keys, database credentials, and cloud secrets through messaging apps, exposing sensitive information to unnecessary security risks. CodeSarthi provides a centralized, encrypted environment-sharing workspace where teams can securely manage, distribute, and control access to application credentials."
};


export const MainCTAbutton = ({ ClassName = "", ctaData }) => {
    const navigate = useNavigate();
    return (


        <div onClick={() => {
            if (ctaData === "Open CodeSarthi") {
                navigate("/app/dashboard")
            } else {
                navigate("/login")
            }
        }} className={` flex items-center justify-between cursor-pointer text-black  font-bold ${ClassName}`}>

            <span className="text-white relative -right-[1px] shrink-0" >
                <svg height="40" viewBox="0 0 15 40" width="15" xmlns="http://www.w3.org/2000/svg" version="1.1" xmlnsXlink="http://www.w3.org/1999/xlink" transform="matrix(-1,0,0,1,0,0)">
                    <path d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0" data-stroke="true"
                        fill="#fff"
                    ></path>
                </svg>
            </span>
            <button className="bg-white  px-4 py-[7.5px] ">{ctaData}</button>
            <span className="text-white relative -left-[1px] shrink-0">
                <svg height="40" viewBox="0 0 15 40" width="15" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0"
                        fill="#fff"
                    />
                </svg>
            </span>
        </div>
    )
}

export const MainCTAbutton2 = ({ ClassName = "", ctaData = "About CodeSarthi", onClick }) => {
    const navigate = useNavigate()
    return (


        <div onClick={() => navigate("/signup")} className={` flex items-center justify-between cursor-pointer text-black  font-bold ${ClassName}`}>

            <span className="text-white relative -right-[1px] shrink-0" >
                <svg className='h-[33px] sm:h-[40px]' viewBox="0 0 15 40" xmlns="http://www.w3.org/2000/svg" version="1.1" xmlnsXlink="http://www.w3.org/1999/xlink" transform="matrix(-1,0,0,1,0,0)">
                    <path d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0" data-stroke="true"
                        strokeWidth='2'
                        stroke='#ffffff'
                    ></path>
                </svg>
            </span>

            <button className="border-white text-white border-b-[1.5px]  border-t-[1.5px] px-2  sm:px-4 py-[4px]  sm:py-[6.9px] bg-black">{ctaData}</button>
            <span className="text-white relative -left-[1px] shrink-0">
                <svg className='h-[33px] sm:h-[40px]' viewBox="0 0 15 40" xmlns="http://www.w3.org/2000/svg">
                    <path
                        d="M0 .5h11A3.5 3.5 0 0 1 14.5 4v20.523a5.5 5.5 0 0 1-1.416 3.684l-8.547 9.477A5.5 5.5 0 0 1 .453 39.5H0"

                        strokeWidth='1'
                        stroke='#ffffff'
                    />
                </svg>
            </span>
        </div>
    )
}

const MainHeader = () => {
    return (
        <section className="relative w-full overflow-hidden flex flex-col items-center justify-center pt-24 pb-20 sm:pt-32 sm:pb-48 px-4 sm:px-6 lg:px-8 min-h-[80vh]">

            {/* Premium Background Image with Smog Gradient */}
            <div className="absolute inset-0 z-0 pointer-events-none">
                <div
                    className="absolute inset-0 w-full h-full bg-cover bg-center bg-no-repeat opacity-40 mix-blend-lighten"
                    style={{ backgroundImage: `url('https://res.cloudinary.com/dj0ivep44/image/upload/v1790955767/ef84ce3a-7db2-4cf3-9b10-2d703bc8f74e.png')` }}
                />
                {/* Smog effect: fades from top to completely black at the bottom */}
                <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/50 to-black" />
            </div>

            <div className="relative mx-auto text-center z-10 flex flex-col items-center animate-fade-in-up">

                {/* Badge/Pill */}
                <div className='flex items-center gap-10 mb-6 sm:mb-8 text-md sm:text-xl font-semibold'>
                    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 border border-white/10 text-white   cursor-pointer hover:bg-white/10 transition-colors shadow-lg backdrop-blur-sm">

                        Solution
                    </div>

                    <div className='text-white/80'>
                        Environment Vaults
                    </div>
                </div>


                {/* Main Heading */}
                <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold text-white tracking-tight leading-[1.1] mb-6 drop-shadow-lg">

                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#00ff87] to-[#60efff]">
                        {Data.titleHighlight}
                    </span> <br className="hidden md:block" />
                    {Data.titleEnd}
                </h1>

                {/* Description */}
                <p className="mt-4 text-base sm:text-lg md:text-xl text-gray-400 max-w-6xl mx-auto leading-relaxed">
                    {Data.description}
                </p>

                {/* Call to Action Buttons */}
                <div className="mt-10 sm:mt-12 flex flex-col sm:flex-row items-center justify-center gap-6 sm:gap-8">
                    <MainCTAbutton ctaData={"Sign Up"} />
                    <MainCTAbutton2 />
                </div>

            </div>
        </section>
    )
}

export default MainHeader
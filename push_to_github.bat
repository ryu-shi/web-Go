@echo off
set /p repo_url="Enter your GitHub repository URL (e.g., https://github.com/username/repo.git): "

if "%repo_url%"=="" (
    echo Error: Repository URL is required.
    pause
    exit /b
)

echo Adding remote origin...
git remote add origin %repo_url%

echo Pushing to main branch...
git push -u origin main

echo.
echo Process completed. If there were errors, please check the URL and try again.
pause

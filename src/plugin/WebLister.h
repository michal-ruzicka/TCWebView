#pragma once

#include <string>

#include <windows.h>  // HINSTANCE

class ProcessorInterface;

//------------------------------------------------------------------------
// The lister window class (WebLister.cpp), registered once.
class WebLister
{
public:
	static void RegisterClass(HINSTANCE hinst);
};
//------------------------------------------------------------------------
